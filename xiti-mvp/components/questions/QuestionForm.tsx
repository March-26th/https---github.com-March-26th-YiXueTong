'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { Button, Form, Input, Select, InputNumber, TreeSelect, Space, message, Modal } from 'antd'
import { PlusOutlined, CloseCircleOutlined } from '@ant-design/icons'
import { Role } from '@prisma/client'
import { apiGet, apiPost, apiPut } from '@/lib/api/client'
import { parseChoiceContent, assembleChoiceContent, type ChoiceOptions, countBlanks, BLANK_MARKER, assembleFillAnswer, parseFillAnswer } from '@/lib/question-content'
import InlineOption, { type InlineOptionRef } from './InlineOption'
import InlineMathField, { type InlineMathFieldRef } from './InlineMathField'
import ComprehensionEditor from './ComprehensionEditor'
import { type SubQuestionData } from './SubQuestionCard'

const { Option } = Select

const TYPE_LABELS: Record<string, string> = {
  SINGLE_CHOICE: '单选题',
  MULTIPLE_CHOICE: '多选题',
  FILL_IN_BLANK: '填空题',
  SHORT_ANSWER: '解答题',
  ESSAY: '论述题',
  COMPREHENSION: '综合题',
}

const SUBJECT_LABELS: Record<string, string> = {
  MATHEMATICS: '数学',
  BIOLOGY: '生物',
  CHINESE: '语文',
}

interface KnowledgePoint {
  id: number
  name: string
  children?: KnowledgePoint[]
}

interface QuestionFormValues {
  subject?: string
  questionType: string
  difficulty: number
  source?: string
  knowledgePointIds?: number[]
  stem?: string
  optionA?: string
  optionB?: string
  optionC?: string
  optionD?: string
  answerChoice?: string
  answerText?: string
  rubric?: string
  shortAnswerContent?: string
  fillContent?: string
  fillAnswers?: string[]
  fillAcceptAnswers?: string[]
  bankType?: string
}

interface Props {
  questionId?: string
  initialValues?: Partial<QuestionFormValues & { content: string; answer?: object }>
  role?: Role
}

function toTreeData(nodes: KnowledgePoint[]): object[] {
  return nodes.map((n) => ({
    title: n.name,
    value: n.id,
    key: n.id,
    children: n.children?.length ? toTreeData(n.children) : undefined,
  }))
}

const OPTION_LABELS = ['A', 'B', 'C', 'D'] as const

export default function QuestionForm({ questionId, initialValues, role }: Props) {
  const router = useRouter()
  const [form] = Form.useForm()
  const [kpTree, setKpTree] = useState<object[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [subjectTypeMap, setSubjectTypeMap] = useState<Record<string, string[]>>({})
  const [compMaterial, setCompMaterial] = useState('')
  const [compSubQuestions, setCompSubQuestions] = useState<SubQuestionData[]>([])
  const questionType = Form.useWatch('questionType', form)
  const subject = Form.useWatch('subject', form)
  const optionRefs = useRef<Record<string, InlineOptionRef | null>>({})
  const fillContentRef = useRef<InlineMathFieldRef>(null)

  const fillContent = Form.useWatch('fillContent', form)
  const blankCount = fillContent ? countBlanks(fillContent) : 0

  useEffect(() => {
    const subj = subject ?? initialValues?.subject ?? 'MATHEMATICS'
    apiGet<KnowledgePoint[]>(`/api/knowledge-points?subject=${subj}`)
      .then((json) => {
        setKpTree(toTreeData(json.data))
        if (initialValues?.knowledgePointIds?.length) {
          form.setFieldValue('knowledgePointIds', initialValues.knowledgePointIds)
        }
      })
  }, [form, subject, initialValues?.subject, initialValues?.knowledgePointIds])

  useEffect(() => {
    apiGet<Record<string, string[]>>('/api/subject-question-types')
      .then((json) => setSubjectTypeMap(json.data))
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (initialValues?.subject) return
    form.setFieldValue('knowledgePointIds', [])
  }, [subject, form, initialValues?.subject])

  useEffect(() => {
    if (!initialValues?.content) return
    if (initialValues.questionType === 'SINGLE_CHOICE' || (!initialValues.questionType && questionType === 'SINGLE_CHOICE')) {
      const { stem, options } = parseChoiceContent(initialValues.content)
      form.setFieldsValue({
        stem,
        optionA: options.A,
        optionB: options.B,
        optionC: options.C,
        optionD: options.D,
      })
    } else if (initialValues.questionType === 'FILL_IN_BLANK' || (!initialValues.questionType && questionType === 'FILL_IN_BLANK')) {
      form.setFieldValue('fillContent', initialValues.content)
      if (initialValues.answer) {
        const parts = parseFillAnswer(initialValues.answer as { parts: Array<{ order: number; answer: string; acceptAnswers?: string[] }> })
        form.setFieldsValue({
          fillAnswers: parts.map((p) => p.answer),
          fillAcceptAnswers: parts.map((p) => (p.acceptAnswers ?? []).join(', ')),
        })
      }
    } else if (initialValues.questionType === 'COMPREHENSION' || (!initialValues.questionType && questionType === 'COMPREHENSION')) {
      const answer = initialValues.answer as { parts: Array<{ order: number; subContent?: string; answer: string; subType?: string; acceptAnswers?: string[]; rubric?: string[]; score?: number }> } | undefined
      setCompMaterial(initialValues.content ?? '')
      if (answer?.parts?.length) {
        setCompSubQuestions(
          answer.parts.map((p) => ({
            subType: p.subType ?? 'SINGLE_CHOICE',
            subContent: p.subContent ?? '',
            score: p.score ?? 5,
            answer: p.answer ?? '',
            acceptAnswers: p.acceptAnswers ?? [],
            rubric: p.rubric?.join('\n') ?? '',
            options: (p.subType === 'SINGLE_CHOICE' || p.subType === 'MULTIPLE_CHOICE') ? { A: '', B: '', C: '', D: '' } : undefined,
            multiAnswer: p.subType === 'MULTIPLE_CHOICE' ? p.answer.split(',').filter(Boolean) : undefined,
          })),
        )
      }
    } else {
      form.setFieldValue('shortAnswerContent', initialValues.content)
    }
  }, [form, initialValues?.content, initialValues?.questionType, initialValues?.answer, questionType])

  useEffect(() => {
    if (questionType !== 'FILL_IN_BLANK') return
    const currentAnswers = form.getFieldValue('fillAnswers') ?? []
    const currentAccept = form.getFieldValue('fillAcceptAnswers') ?? []
    if (currentAnswers.length === blankCount && currentAccept.length === blankCount) return
    const newAnswers = Array.from({ length: blankCount }, (_, i) => currentAnswers[i] ?? '')
    const newAccept = Array.from({ length: blankCount }, (_, i) => currentAccept[i] ?? '')
    form.setFieldsValue({ fillAnswers: newAnswers, fillAcceptAnswers: newAccept })
  }, [blankCount, form, questionType])

  const handleInsertBlank = useCallback(() => {
    if (fillContentRef.current) {
      fillContentRef.current.insertAtCursor(BLANK_MARKER)
    } else {
      const current = form.getFieldValue('fillContent') ?? ''
      form.setFieldValue('fillContent', current + BLANK_MARKER)
    }
  }, [form])

  const handleRemoveBlankAt = useCallback((index: number) => {
    const current = form.getFieldValue('fillContent') ?? ''
    const currentAnswers = form.getFieldValue('fillAnswers') ?? []
    const currentAccept = form.getFieldValue('fillAcceptAnswers') ?? []

    if (currentAnswers[index]?.trim() || currentAccept[index]?.trim()) {
      Modal.confirm({
        title: '删除空位',
        content: `第 ${index + 1} 空已填写答案，删除后该空答案将丢失。是否继续？`,
        okText: '确认删除',
        cancelText: '取消',
        onOk: () => {
          let count = 0
          const newContent = current.replace(/___/g, (_match: string) => {
            if (count === index) { count++; return '' }
            count++; return BLANK_MARKER
          })
          const newAnswers = currentAnswers.filter((_: string, i: number) => i !== index)
          const newAccept = currentAccept.filter((_: string, i: number) => i !== index)
          form.setFieldsValue({ fillContent: newContent, fillAnswers: newAnswers, fillAcceptAnswers: newAccept })
        },
      })
    } else {
      let count = 0
      const newContent = current.replace(/___/g, (_match: string) => {
        if (count === index) { count++; return '' }
        count++; return BLANK_MARKER
      })
      const newAnswers = currentAnswers.filter((_: string, i: number) => i !== index)
      const newAccept = currentAccept.filter((_: string, i: number) => i !== index)
      form.setFieldsValue({ fillContent: newContent, fillAnswers: newAnswers, fillAcceptAnswers: newAccept })
    }
  }, [form])

  const handleSubmit = useCallback(
    async (values: QuestionFormValues) => {
      if (values.questionType === 'FILL_IN_BLANK') {
        const answers = values.fillAnswers ?? []
        const filledCount = answers.filter((a) => a?.trim()).length
        if (filledCount < blankCount) {
          message.error(`还有 ${blankCount - filledCount} 个空位未填写答案`)
          return
        }
      }

      setSubmitting(true)
      try {
        let content: string
        let answer: object

        if (values.questionType === 'SINGLE_CHOICE') {
          const options: ChoiceOptions = {
            A: values.optionA ?? '',
            B: values.optionB ?? '',
            C: values.optionC ?? '',
            D: values.optionD ?? '',
          }
          content = assembleChoiceContent(values.stem ?? '', options)
          answer = { parts: [{ order: 0, answer: values.answerChoice }] }
        } else if (values.questionType === 'FILL_IN_BLANK') {
          content = values.fillContent ?? ''
          const fillAnswers = values.fillAnswers ?? []
          const fillAcceptAnswers = values.fillAcceptAnswers ?? []
          answer = assembleFillAnswer(
            fillAnswers.map((ans, i) => ({
              order: i,
              answer: ans,
              acceptAnswers: fillAcceptAnswers[i]
                ? fillAcceptAnswers[i].split(',').map((s: string) => s.trim()).filter(Boolean)
                : undefined,
            })),
          )
        } else if (values.questionType === 'COMPREHENSION') {
          content = compMaterial
          answer = {
            parts: compSubQuestions.map((sq, i) => {
              const part: Record<string, unknown> = {
                order: i,
                subContent: sq.subContent,
                answer: sq.answer,
                subType: sq.subType,
                score: sq.score,
              }
              if (sq.acceptAnswers?.length) part.acceptAnswers = sq.acceptAnswers
              if (sq.rubric) part.rubric = sq.rubric.split('\n').filter(Boolean)
              return part
            }),
          }
        } else {
          content = values.shortAnswerContent ?? ''
          answer = {
            parts: [
              {
                order: 0,
                answer: values.answerText ?? '',
                rubric: values.rubric
                  ? values.rubric.split('\n').filter(Boolean)
                  : undefined,
              },
            ],
          }
        }

        const payload = {
          subject: values.subject ?? 'MATHEMATICS',
          questionType: values.questionType,
          content,
          difficulty: values.difficulty,
          source: values.source,
          knowledgePointIds: values.knowledgePointIds ?? [],
          answer,
          ...(role === 'SUPER_ADMIN' && values.bankType ? { bankType: values.bankType } : {}),
        }

        if (questionId) {
          await apiPut(`/api/questions/${questionId}`, payload)
        } else {
          await apiPost('/api/questions', payload)
        }
        message.success(questionId ? '题目已更新' : '题目已创建')
        router.push('/dashboard/questions')
        router.refresh()
      } catch (e) {
        message.error('保存失败：' + (e instanceof Error ? e.message : '未知错误'))
      } finally {
        setSubmitting(false)
      }
    },
    [questionId, router, blankCount, role],
  )

  return (
    <Form
      form={form}
      layout="vertical"
      initialValues={{ difficulty: 3, questionType: 'SINGLE_CHOICE', subject: 'MATHEMATICS', ...initialValues, knowledgePointIds: undefined, fillAnswers: [], fillAcceptAnswers: [] }}
      onFinish={handleSubmit}
      className="max-w-2xl"
    >
      <Form.Item label="学科" name="subject" rules={[{ required: true }]}>
        <Select placeholder="选择学科">
          {Object.entries(SUBJECT_LABELS).map(([key, label]) => (
            <Option key={key} value={key}>{label}</Option>
          ))}
        </Select>
      </Form.Item>

      <Form.Item label="题型" name="questionType" rules={[{ required: true }]}>
        <Select placeholder="选择题型">
          {(subjectTypeMap[subject ?? 'MATHEMATICS'] ?? ['SINGLE_CHOICE', 'FILL_IN_BLANK', 'SHORT_ANSWER']).map((t) => (
            <Option key={t} value={t}>{TYPE_LABELS[t] ?? t}</Option>
          ))}
        </Select>
      </Form.Item>

      {role === 'SUPER_ADMIN' && !questionId && (
        <Form.Item label="题库类型" name="bankType" initialValue="PUBLIC">
          <Select>
            <Option value="PUBLIC">公共题库</Option>
            <Option value="SCHOOL">校本题库</Option>
            <Option value="PERSONAL">个人题库</Option>
          </Select>
        </Form.Item>
      )}

      {questionType === 'SINGLE_CHOICE' ? (
        <>
          <div className="mb-4">
            <div className="text-sm font-medium text-gray-700 mb-1">题干（点击编辑，支持 $LaTeX$ 公式）</div>
            <Form.Item name="stem" noStyle rules={[{ required: true, message: '请输入题干' }]}>
              <InlineMathField placeholder="例：函数 $f(x)=x^2-4x+3$ 在区间 $[0,3]$ 上的最小值为（  ）" minRows={3} />
            </Form.Item>
          </div>

          <div className="mb-6">
            <div className="text-sm font-medium text-gray-700 mb-2">选项（点击编辑，Enter 跳转下一项）</div>
            <div className="space-y-1">
              {OPTION_LABELS.map((label, idx) => (
                <Form.Item key={label} name={`option${label}`} noStyle rules={[{ required: true, message: `请输入选项 ${label}` }]}>
                  <InlineOption
                    ref={(el) => { optionRefs.current[label] = el }}
                    label={label}
                    onNext={() => {
                      const nextLabel = OPTION_LABELS[idx + 1]
                      if (nextLabel) {
                        optionRefs.current[nextLabel]?.startEditing()
                      }
                    }}
                  />
                </Form.Item>
              ))}
            </div>
          </div>

          <Form.Item label="正确答案" name="answerChoice" rules={[{ required: true, message: '请选择正确答案' }]}>
            <Select placeholder="选择正确选项">
              {['A', 'B', 'C', 'D'].map((o) => (
                <Option key={o} value={o}>{o}</Option>
              ))}
            </Select>
          </Form.Item>
        </>
      ) : questionType === 'FILL_IN_BLANK' ? (
        <>
          <div className="mb-4">
            <div className="text-sm font-medium text-gray-700 mb-1">题目内容（点击编辑，支持 $LaTeX$ 公式）</div>
            <div className="flex gap-2 mb-2">
              <Button size="small" icon={<PlusOutlined />} onClick={handleInsertBlank}>
                插入空位
              </Button>
              {blankCount > 0 && (
                <span className="text-xs text-gray-500 leading-7">检测到 {blankCount} 个空位</span>
              )}
            </div>
            <Form.Item name="fillContent" noStyle rules={[{ required: true, message: '请输入题目内容' }]}>
              <InlineMathField ref={fillContentRef} placeholder={`例：函数 $f(x)=x^2-4x+3$ 的最小值为${BLANK_MARKER}，此时 $x=${BLANK_MARKER}`} minRows={4} />
            </Form.Item>
          </div>

          {blankCount > 0 && (
            <div className="mb-6">
              <div className="text-sm font-medium text-gray-700 mb-2">空位答案</div>
              <div className="space-y-3">
                {Array.from({ length: blankCount }, (_, i) => (
                  <div key={i} className="border border-gray-200 rounded-lg p-3 bg-gray-50/50 relative group">
                    <div className="flex items-center justify-between mb-2">
                      <div className="text-xs font-semibold text-gray-500">第 {i + 1} 空</div>
                      <Button
                        size="small"
                        type="text"
                        danger
                        icon={<CloseCircleOutlined />}
                        className="opacity-0 group-hover:opacity-100 transition-opacity"
                        onClick={() => handleRemoveBlankAt(i)}
                      >
                        删除此空
                      </Button>
                    </div>
                    <div className="space-y-2">
                      <Form.Item
                        name={['fillAnswers', i]}
                        noStyle
                        rules={[{ required: true, message: `请输入第 ${i + 1} 空答案` }]}
                      >
                        <InlineMathField placeholder={`第 ${i + 1} 空标准答案`} minRows={1} />
                      </Form.Item>
                      <Form.Item name={['fillAcceptAnswers', i]} noStyle>
                        <Input
                          placeholder="可接受答案（逗号分隔，如：-1, 负一）"
                          size="small"
                          className="text-sm"
                        />
                      </Form.Item>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      ) : questionType === 'COMPREHENSION' ? (
        <ComprehensionEditor
          material={compMaterial}
          subQuestions={compSubQuestions}
          allowedTypes={subjectTypeMap[subject ?? 'MATHEMATICS'] ?? ['SINGLE_CHOICE', 'FILL_IN_BLANK', 'SHORT_ANSWER']}
          onMaterialChange={setCompMaterial}
          onSubQuestionsChange={setCompSubQuestions}
        />
      ) : (
        <>
          <div className="mb-4">
            <div className="text-sm font-medium text-gray-700 mb-1">题目内容（点击编辑，支持 $LaTeX$ 公式）</div>
            <Form.Item name="shortAnswerContent" noStyle rules={[{ required: true, message: '请输入题目内容' }]}>
              <InlineMathField placeholder="例：求函数 $f(x)=x^3-3x$ 的单调区间和极值。" minRows={4} />
            </Form.Item>
          </div>
          <div className="mb-4">
            <div className="text-sm font-medium text-gray-700 mb-1">标准答案（点击编辑，支持 $LaTeX$ 公式）</div>
            <Form.Item name="answerText" noStyle rules={[{ required: true, message: '请输入标准答案' }]}>
              <InlineMathField placeholder="输入标准答案，如：$f'(x)=\\frac{1}{x}+2x-2$，单调递增，无极值。" minRows={3} />
            </Form.Item>
          </div>
          <div className="mb-4">
            <div className="text-sm font-medium text-gray-700 mb-1">评分要点（点击编辑，每行一条，供 AI 批改参考）</div>
            <Form.Item name="rubric" noStyle>
              <InlineMathField placeholder="例：&#10;求导正确&#10;单调性结论完整" minRows={3} />
            </Form.Item>
          </div>
        </>
      )}

      <Form.Item label="难度" name="difficulty" rules={[{ required: true }]}>
        <InputNumber min={1} max={5} />
      </Form.Item>

      <Form.Item label="知识点" name="knowledgePointIds">
        <TreeSelect
          treeData={kpTree}
          multiple
          treeCheckable
          showCheckedStrategy="SHOW_CHILD"
          placeholder="选择知识点"
          allowClear
        />
      </Form.Item>

      <Form.Item label="来源" name="source">
        <Input placeholder="例：2024 全国卷 I" />
      </Form.Item>

      <Form.Item>
        <Space>
          <Button type="primary" htmlType="submit" loading={submitting}>
            {questionId ? '保存修改' : '创建题目'}
          </Button>
          <Button onClick={() => router.back()}>取消</Button>
        </Space>
      </Form.Item>
    </Form>
  )
}
