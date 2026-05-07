import { PrismaClient, Prisma } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import { generateLayout, computeLayoutHash } from '../lib/answer-sheet/layout'

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
})

const DEMO_AUTH_USER_ID = '71953ebb-34e1-4aba-9525-764a49e9b11c'

const STUDENT_IDS = Array.from({ length: 10 }, (_, i) =>
  `00000000-0000-0000-0000-${String(i + 2).padStart(12, '0')}`,
)

const SCHOOL2_TEACHER_AUTH = '20000000-0000-0000-0000-000000000001'
const SCHOOL2_ADMIN_AUTH = '20000000-0000-0000-0000-000000000002'
const SCHOOL2_STUDENT_AUTHS = Array.from({ length: 5 }, (_, i) =>
  `20000000-0000-0000-0001-${String(i + 1).padStart(12, '0')}`,
)

const EXTRA_TEACHER_AUTHS = ['30000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002']

const DISABLED_TEACHER_AUTH = '40000000-0000-0000-0000-000000000001'
const CHINESE_TEACHER_AUTH = '50000000-0000-0000-0000-000000000001'
const SCHOOL2_BIO_TEACHER_AUTH = '20000000-0000-0000-0000-000000000003'
const SCHOOL2_DISABLED_STUDENT_AUTH = '20000000-0000-0000-0002-000000000001'

const EXAM_DATES = [
  new Date('2026-03-10'),
  new Date('2026-03-25'),
  new Date('2026-04-10'),
  new Date('2026-03-15'),
  new Date('2026-03-30'),
  new Date('2026-04-15'),
  new Date('2026-03-12'),
  new Date('2026-04-08'),
  new Date('2026-04-20'),
]

interface SeedQuestion {
  content: string
  type: 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'SHORT_ANSWER' | 'FILL_IN_BLANK' | 'ESSAY' | 'COMPREHENSION'
  answer: Prisma.InputJsonValue
  explanation?: Prisma.InputJsonValue
  difficulty: number
  kpName: string
  score: number
  subject: 'MATHEMATICS' | 'BIOLOGY' | 'CHINESE'
}

interface WrongSpec {
  questionIndex: number
  studentAnswer: string
  score: number
  isCorrect: boolean | null
  needsReview?: boolean
  mastered?: boolean
  scoreStatus?: 'FINAL' | 'PENDING_REVIEW'
  aiComment?: string | null
  regionImageUrl?: string | null
}

const mathQuestions: SeedQuestion[] = [
  {
    content: '函数 $f(x)=x^2-4x+3$ 在区间 $[0,3]$ 上的最小值为（  ）\n\nA. $-1$\nB. $0$\nC. $1$\nD. $3$',
    type: 'SINGLE_CHOICE',
    answer: { parts: [{ order: 0, answer: 'A' }] },
    explanation: { analysis: '配方 $f(x)=(x-2)^2-1$，顶点在 $x=2\\in[0,3]$，最小值 $-1$。' },
    difficulty: 2,
    kpName: '函数',
    score: 5,
    subject: 'MATHEMATICS',
  },
  {
    content: '等差数列 $\\{a_n\\}$ 中 $a_1=2,\\ d=3$，则 $a_{10}=$（  ）\n\nA. $27$\nB. $29$\nC. $30$\nD. $32$',
    type: 'SINGLE_CHOICE',
    answer: { parts: [{ order: 0, answer: 'B' }] },
    explanation: { analysis: '$a_{10}=a_1+9d=2+27=29$。' },
    difficulty: 1,
    kpName: '数列',
    score: 5,
    subject: 'MATHEMATICS',
  },
  {
    content: '不等式 $x^2-5x+6<0$ 的解集为（  ）\n\nA. $(2,3)$\nB. $(-\\infty,2)\\cup(3,+\\infty)$\nC. $[2,3]$\nD. $\\mathbb{R}$',
    type: 'SINGLE_CHOICE',
    answer: { parts: [{ order: 0, answer: 'A' }] },
    explanation: { analysis: '$(x-2)(x-3)<0$，所以 $2<x<3$。' },
    difficulty: 2,
    kpName: '不等式',
    score: 5,
    subject: 'MATHEMATICS',
  },
  {
    content: '$\\sin\\dfrac{\\pi}{6}+\\cos\\dfrac{\\pi}{3}=$（  ）\n\nA. $0$\nB. $\\dfrac{1}{2}$\nC. $1$\nD. $\\sqrt{3}$',
    type: 'SINGLE_CHOICE',
    answer: { parts: [{ order: 0, answer: 'C' }] },
    explanation: { analysis: '$\\sin\\frac{\\pi}{6}=\\frac{1}{2},\\ \\cos\\frac{\\pi}{3}=\\frac{1}{2}$，和为 $1$。' },
    difficulty: 1,
    kpName: '三角函数',
    score: 5,
    subject: 'MATHEMATICS',
  },
  {
    content: '投掷一枚均匀骰子一次，出现偶数点的概率为（  ）\n\nA. $\\dfrac{1}{6}$\nB. $\\dfrac{1}{3}$\nC. $\\dfrac{1}{2}$\nD. $\\dfrac{2}{3}$',
    type: 'SINGLE_CHOICE',
    answer: { parts: [{ order: 0, answer: 'C' }] },
    explanation: { analysis: '偶数点有 2, 4, 6 三个，概率 $\\frac{3}{6}=\\frac{1}{2}$。' },
    difficulty: 1,
    kpName: '概率',
    score: 5,
    subject: 'MATHEMATICS',
  },
  {
    content: '函数 $y=x^3-3x$ 在 $x=1$ 处的导数值为（  ）\n\nA. $-3$\nB. $0$\nC. $3$\nD. $6$',
    type: 'SINGLE_CHOICE',
    answer: { parts: [{ order: 0, answer: 'B' }] },
    explanation: { analysis: "$y'=3x^2-3$，代入 $x=1$ 得 $0$。" },
    difficulty: 2,
    kpName: '导数',
    score: 5,
    subject: 'MATHEMATICS',
  },
  {
    content: '函数 $f(x)=x^2-4x+3$ 的最小值为___，此时 $x=$___。',
    type: 'FILL_IN_BLANK',
    answer: {
      parts: [
        { order: 0, answer: '$-1$', acceptAnswers: ['-1', '负一'] },
        { order: 1, answer: '$2$', acceptAnswers: ['2', '二'] },
      ],
    },
    explanation: { analysis: '配方 $f(x)=(x-2)^2-1$，最小值 $-1$，此时 $x=2$。' },
    difficulty: 2,
    kpName: '函数',
    score: 10,
    subject: 'MATHEMATICS',
  },
  {
    content: '等差数列 $\\{a_n\\}$ 中 $a_1=2,\\ d=3$，则 $a_{10}=$___，前 10 项和 $S_{10}=$___。',
    type: 'FILL_IN_BLANK',
    answer: {
      parts: [
        { order: 0, answer: '$29$' },
        { order: 1, answer: '$155$' },
      ],
    },
    explanation: { analysis: '$a_{10}=2+9\\times 3=29$，$S_{10}=10\\times 2+\\frac{10\\times 9}{2}\\times 3=155$。' },
    difficulty: 2,
    kpName: '数列',
    score: 10,
    subject: 'MATHEMATICS',
  },
  {
    content: '不等式 $x^2-5x+6<0$ 的解集为___。',
    type: 'FILL_IN_BLANK',
    answer: {
      parts: [
        { order: 0, answer: '$(2,3)$', acceptAnswers: ['(2,3)', '$2<x<3$'] },
      ],
    },
    explanation: { analysis: '$(x-2)(x-3)<0$，所以 $2<x<3$。' },
    difficulty: 2,
    kpName: '不等式',
    score: 5,
    subject: 'MATHEMATICS',
  },
  {
    content: '已知函数 $f(x)=\\ln x + x^2-2x$。\n(1) 求 $f(x)$ 的单调区间；\n(2) 判断 $f(x)$ 是否存在极值，若存在求之。',
    type: 'SHORT_ANSWER',
    answer: {
      parts: [{
        order: 0,
        answer: "$f'(x)=\\frac{1}{x}+2x-2=\\frac{2x^2-2x+1}{x}$。分子 $2x^2-2x+1$ 判别式 $\\Delta=4-8<0$，恒正；定义域 $x>0$ 时 $f'(x)>0$，$f$ 在 $(0,+\\infty)$ 单调递增，无极值。",
        rubric: ['求导正确', '判别式分析', '单调性结论', '极值结论'],
      }],
    },
    explanation: { analysis: '关键是判别式分析，避免漏掉定义域 $x>0$。' },
    difficulty: 4,
    kpName: '导数',
    score: 15,
    subject: 'MATHEMATICS',
  },
  {
    content: '在 $\\triangle ABC$ 中，已知 $a=2,\\ b=\\sqrt{3},\\ A=\\dfrac{\\pi}{3}$。求角 $B$。',
    type: 'SHORT_ANSWER',
    answer: {
      parts: [{
        order: 0,
        answer: '由正弦定理 $\\dfrac{a}{\\sin A}=\\dfrac{b}{\\sin B}$，得 $\\sin B=\\dfrac{b\\sin A}{a}=\\dfrac{\\sqrt{3}\\cdot\\frac{\\sqrt{3}}{2}}{2}=\\dfrac{3}{4}$。因 $b<a$，故 $B<A$，所以 $B=\\arcsin\\dfrac{3}{4}$。',
        rubric: ['正弦定理应用', '计算 $\\sin B$', '判断 $B$ 范围'],
      }],
    },
    difficulty: 3,
    kpName: '三角函数',
    score: 12,
    subject: 'MATHEMATICS',
  },
  {
    content: '已知数列 $\\{a_n\\}$ 满足 $a_1=1,\\ a_{n+1}=2a_n+1$。求 $\\{a_n\\}$ 的通项公式。',
    type: 'SHORT_ANSWER',
    answer: {
      parts: [{
        order: 0,
        answer: '两边加 $1$：$a_{n+1}+1=2(a_n+1)$，故 $\\{a_n+1\\}$ 是以 $a_1+1=2$ 为首项、公比 $2$ 的等比数列。所以 $a_n+1=2\\cdot 2^{n-1}=2^n$，即 $a_n=2^n-1$。',
        rubric: ['构造辅助数列', '判断等比', '求通项', '回代验证'],
      }],
    },
    difficulty: 3,
    kpName: '数列',
    score: 13,
    subject: 'MATHEMATICS',
  },
  {
    content: '某袋中装有 5 个白球和 3 个红球，从中任取 2 个。求恰好取到 1 个红球的概率。',
    type: 'SHORT_ANSWER',
    answer: {
      parts: [{
        order: 0,
        answer: '总方法数 $C_8^2=28$。恰好 1 红 1 白的方法数 $C_3^1\\cdot C_5^1=15$。概率 $P=\\dfrac{15}{28}$。',
        rubric: ['总数 $C_8^2$', '有利事件数', '最终概率'],
      }],
    },
    difficulty: 2,
    kpName: '概率',
    score: 10,
    subject: 'MATHEMATICS',
  },
]

const draftMathQuestions: SeedQuestion[] = [
  {
    content: '定积分 $\\int_0^1 (2x+1)\\,dx$ 的值为（  ）\n\nA. $1$\nB. $2$\nC. $3$\nD. $4$',
    type: 'SINGLE_CHOICE',
    answer: { parts: [{ order: 0, answer: 'B' }] },
    explanation: { analysis: '$\\int_0^1(2x+1)dx=[x^2+x]_0^1=2$。' },
    difficulty: 2,
    kpName: '积分',
    score: 5,
    subject: 'MATHEMATICS',
  },
  {
    content: '某样本数据为 $2, 4, 6, 8, 10$，则其方差为___。',
    type: 'FILL_IN_BLANK',
    answer: { parts: [{ order: 0, answer: '$8$', acceptAnswers: ['8'] }] },
    explanation: { analysis: '均值 $\\bar{x}=6$，方差 $\\frac{1}{5}\\sum(x_i-6)^2=8$。' },
    difficulty: 2,
    kpName: '统计',
    score: 5,
    subject: 'MATHEMATICS',
  },
]

const schoolPendingMathQuestions: SeedQuestion[] = [
  {
    content: '函数 $f(x)=\\dfrac{1}{x}$ 的图像关于___对称。',
    type: 'FILL_IN_BLANK',
    answer: { parts: [{ order: 0, answer: '原点', acceptAnswers: ['原点', '奇对称'] }] },
    explanation: { analysis: '$f(-x)=-f(x)$，奇函数关于原点对称。' },
    difficulty: 1,
    kpName: '函数',
    score: 5,
    subject: 'MATHEMATICS',
  },
  {
    content: '已知等比数列 $\\{a_n\\}$ 中 $a_1=1,\\ q=2$，求前 $n$ 项和 $S_n$ 的公式并证明 $S_n > a_n$ 对 $n \\geq 2$ 成立。',
    type: 'SHORT_ANSWER',
    answer: {
      parts: [{
        order: 0,
        answer: '$S_n=\\frac{1\\cdot(2^n-1)}{2-1}=2^n-1$。$S_n-a_n=2^n-1-2^{n-1}=2^{n-1}-1$，当 $n\\geq 2$ 时 $2^{n-1}-1\\geq 1>0$。',
        rubric: ['求和公式', '作差比较', '不等式证明'],
      }],
    },
    difficulty: 3,
    kpName: '数列',
    score: 12,
    subject: 'MATHEMATICS',
  },
]

const biologyQuestions: SeedQuestion[] = [
  {
    content: '原核细胞与真核细胞最根本的区别在于（  ）\n\nA. 有无细胞壁\nB. 有无核膜\nC. 有无DNA\nD. 有无核糖体',
    type: 'SINGLE_CHOICE',
    answer: { parts: [{ order: 0, answer: 'B' }] },
    explanation: { analysis: '原核细胞无以核膜为界限的细胞核，这是与真核细胞最根本的区别。' },
    difficulty: 1,
    kpName: '细胞结构',
    score: 5,
    subject: 'BIOLOGY',
  },
  {
    content: '有氧呼吸的第二阶段发生在（  ）\n\nA. 细胞质基质\nB. 线粒体基质\nC. 线粒体内膜\nD. 细胞膜',
    type: 'SINGLE_CHOICE',
    answer: { parts: [{ order: 0, answer: 'B' }] },
    explanation: { analysis: '有氧呼吸第二阶段：丙酮酸在线粒体基质中与水反应生成 $CO_2$ 和 $[H]$。' },
    difficulty: 2,
    kpName: '细胞代谢',
    score: 5,
    subject: 'BIOLOGY',
  },
  {
    content: 'DNA 的基本单位是___，两条链通过___键连接。',
    type: 'FILL_IN_BLANK',
    answer: {
      parts: [
        { order: 0, answer: '脱氧核苷酸', acceptAnswers: ['脱氧核苷酸', '4种脱氧核苷酸'] },
        { order: 1, answer: '氢', acceptAnswers: ['氢', '氢键'] },
      ],
    },
    explanation: { analysis: 'DNA由脱氧核苷酸聚合而成，双链间通过氢键连接碱基对。' },
    difficulty: 1,
    kpName: 'DNA',
    score: 10,
    subject: 'BIOLOGY',
  },
  {
    content: '转录的场所是___，翻译的场所是___。',
    type: 'FILL_IN_BLANK',
    answer: {
      parts: [
        { order: 0, answer: '细胞核', acceptAnswers: ['细胞核', '主要在细胞核'] },
        { order: 1, answer: '核糖体', acceptAnswers: ['核糖体'] },
      ],
    },
    explanation: { analysis: '转录以DNA为模板在细胞核中合成mRNA，翻译在核糖体上以mRNA为模板合成蛋白质。' },
    difficulty: 2,
    kpName: '基因表达',
    score: 10,
    subject: 'BIOLOGY',
  },
  {
    content: '简述光合作用光反应阶段的主要变化。',
    type: 'SHORT_ANSWER',
    answer: {
      parts: [{
        order: 0,
        answer: '光反应在类囊体薄膜上进行：①水的光解：$H_2O$ 在光下分解为 $[H]$ 和 $O_2$；②ATP的合成：ADP与Pi结合生成ATP；③NADPH的生成。光能转化为活跃的化学能储存在ATP和NADPH中。',
        rubric: ['水光解', 'ATP合成', 'NADPH生成', '能量转化'],
      }],
    },
    difficulty: 3,
    kpName: '细胞代谢',
    score: 12,
    subject: 'BIOLOGY',
  },
  {
    content: '简述DNA复制的过程及特点。',
    type: 'SHORT_ANSWER',
    answer: {
      parts: [{
        order: 0,
        answer: 'DNA复制发生在细胞分裂间期：①解旋：在解旋酶作用下，双链解开；②复制：以每条链为模板，按碱基互补配对原则合成新链。特点：半保留复制（新DNA各含一条母链和一条子链）、边解旋边复制、多起点复制。',
        rubric: ['解旋过程', '复制过程', '半保留复制', '边解旋边复制'],
      }],
    },
    difficulty: 3,
    kpName: 'DNA',
    score: 13,
    subject: 'BIOLOGY',
  },
]

const school2MathQuestions: SeedQuestion[] = [
  {
    content: '集合 $A=\\{1,2,3\\}$，$B=\\{2,3,4\\}$，则 $A \\cap B=$（  ）\n\nA. $\\{1\\}$\nB. $\\{2,3\\}$\nC. $\\{4\\}$\nD. $\\{1,2,3,4\\}$',
    type: 'SINGLE_CHOICE',
    answer: { parts: [{ order: 0, answer: 'B' }] },
    difficulty: 1,
    kpName: '函数',
    score: 5,
    subject: 'MATHEMATICS',
  },
  {
    content: '等比数列 $\\{a_n\\}$ 中 $a_1=3,\\ q=2$，则 $a_4=$（  ）\n\nA. $12$\nB. $18$\nC. $24$\nD. $48$',
    type: 'SINGLE_CHOICE',
    answer: { parts: [{ order: 0, answer: 'C' }] },
    difficulty: 1,
    kpName: '数列',
    score: 5,
    subject: 'MATHEMATICS',
  },
  {
    content: '解不等式 $2x-1>0$，得 $x>$___。',
    type: 'FILL_IN_BLANK',
    answer: { parts: [{ order: 0, answer: '$\\dfrac{1}{2}$', acceptAnswers: ['1/2', '0.5'] }] },
    difficulty: 1,
    kpName: '不等式',
    score: 10,
    subject: 'MATHEMATICS',
  },
  {
    content: '求函数 $f(x)=x^3$ 在 $x=2$ 处的导数值。',
    type: 'SHORT_ANSWER',
    answer: {
      parts: [{
        order: 0,
        answer: "$f'(x)=3x^2$，代入 $x=2$ 得 $f'(2)=12$。",
        rubric: ['求导', '代入计算'],
      }],
    },
    difficulty: 2,
    kpName: '导数',
    score: 15,
    subject: 'MATHEMATICS',
  },
]

const publicBiologyQuestions: SeedQuestion[] = [
  {
    content: '细胞膜的功能不包括（  ）\n\nA. 将细胞与外界环境分隔开\nB. 控制物质进出细胞\nC. 进行细胞间的信息传递\nD. 合成蛋白质',
    type: 'SINGLE_CHOICE',
    answer: { parts: [{ order: 0, answer: 'D' }] },
    explanation: { analysis: '合成蛋白质是核糖体的功能，不是细胞膜的功能。细胞膜三大功能：分隔、控制物质进出、信息传递。' },
    difficulty: 1,
    kpName: '细胞结构',
    score: 5,
    subject: 'BIOLOGY',
  },
  {
    content: '减数第一次分裂前期，同源染色体发生___和___，其中___导致基因重组。',
    type: 'FILL_IN_BLANK',
    answer: {
      parts: [
        { order: 0, answer: '联会', acceptAnswers: ['联会', '同源染色体联会'] },
        { order: 1, answer: '交叉互换', acceptAnswers: ['交叉互换'] },
        { order: 2, answer: '交叉互换', acceptAnswers: ['交叉互换'] },
      ],
    },
    explanation: { analysis: '减数第一次分裂前期，同源染色体联会形成四分体，非姐妹染色单体间可发生交叉互换，导致基因重组。' },
    difficulty: 3,
    kpName: '基因表达',
    score: 10,
    subject: 'BIOLOGY',
  },
  {
    content: '某植物的红花（A）对白花（a）为显性，宽叶（B）对窄叶（b）为显性，两对基因独立遗传。现有一红花宽叶植株与白花窄叶植株杂交，子代中红花窄叶占 $\\dfrac{3}{8}$。请分析亲本基因型并说明理由。',
    type: 'SHORT_ANSWER',
    answer: {
      parts: [{
        order: 0,
        answer: '子代红花:白花=3:1，说明亲本为Aa×aa；子代宽叶:窄叶=1:1（因窄叶占3/8÷(3/4)=1/2），说明亲本为Bb×bb。故亲本基因型为AaBb×aabb。',
        rubric: ['红花比例分析', '宽叶比例分析', '亲本基因型结论'],
      }],
    },
    difficulty: 4,
    kpName: '基因表达',
    score: 13,
    subject: 'BIOLOGY',
  },
]

const pendingReviewForPublicQuestions: SeedQuestion[] = [
  {
    content: '已知向量 $\\vec{a}=(1,2)$，$\\vec{b}=(3,-1)$，则 $\\vec{a}\\cdot\\vec{b}=$（  ）\n\nA. $1$\nB. $5$\nC. $-1$\nD. $7$',
    type: 'SINGLE_CHOICE',
    answer: { parts: [{ order: 0, answer: 'A' }] },
    explanation: { analysis: '$\\vec{a}\\cdot\\vec{b}=1\\times 3+2\\times(-1)=3-2=1$。' },
    difficulty: 2,
    kpName: '三角函数',
    score: 5,
    subject: 'MATHEMATICS',
  },
  {
    content: '生态系统中能量流动的特点是___和___。',
    type: 'FILL_IN_BLANK',
    answer: {
      parts: [
        { order: 0, answer: '单向流动', acceptAnswers: ['单向流动', '单向'] },
        { order: 1, answer: '逐级递减', acceptAnswers: ['逐级递减', '递减'] },
      ],
    },
    explanation: { analysis: '生态系统能量流动的特点是单向流动、逐级递减，相邻营养级传递效率约10%~20%。' },
    difficulty: 2,
    kpName: '细胞代谢',
    score: 10,
    subject: 'BIOLOGY',
  },
]

const rejectedQuestions: SeedQuestion[] = [
  {
    content: '已知复数 $z$ 满足 $|z|=2$，则 $z$ 的虚部为___。',
    type: 'FILL_IN_BLANK',
    answer: { parts: [{ order: 0, answer: '条件不足', acceptAnswers: ['条件不足', '无法确定'] }] },
    explanation: { analysis: '仅知模长无法确定虚部，需要更多条件。' },
    difficulty: 2,
    kpName: '函数',
    score: 5,
    subject: 'MATHEMATICS',
  },
]

const school2BiologyQuestions: SeedQuestion[] = [
  {
    content: '细胞膜的结构特点是（  ）\n\nA. 选择透过性\nB. 一定的流动性\nC. 保护功能\nD. 信息传递',
    type: 'SINGLE_CHOICE',
    answer: { parts: [{ order: 0, answer: 'B' }] },
    explanation: { analysis: '细胞膜的结构特点是具有一定的流动性，功能特点是选择透过性。' },
    difficulty: 1,
    kpName: '细胞结构',
    score: 5,
    subject: 'BIOLOGY',
  },
  {
    content: '光合作用暗反应阶段中，$CO_2$ 被___固定后生成___。',
    type: 'FILL_IN_BLANK',
    answer: {
      parts: [
        { order: 0, answer: '$C_5$', acceptAnswers: ['C5', '五碳化合物'] },
        { order: 1, answer: '$C_3$', acceptAnswers: ['C3', '三碳化合物'] },
      ],
    },
    explanation: { analysis: '暗反应中CO2与C5结合生成2个C3，即CO2的固定。' },
    difficulty: 2,
    kpName: '细胞代谢',
    score: 10,
    subject: 'BIOLOGY',
  },
  {
    content: '简述基因分离定律的实质。',
    type: 'SHORT_ANSWER',
    answer: {
      parts: [{
        order: 0,
        answer: '在杂合子中，等位基因分别位于一对同源染色体上，减数分裂形成配子时，等位基因随同源染色体的分开而分离，分别进入不同的配子中，独立地随配子遗传给后代。',
        rubric: ['等位基因位置', '减数分裂行为', '配子中分离', '独立遗传'],
      }],
    },
    difficulty: 3,
    kpName: '基因表达',
    score: 12,
    subject: 'BIOLOGY',
  },
]

const mathMultiChoiceQuestions: SeedQuestion[] = [
  {
    content: '已知函数 $f(x)=x^3-3x$，下列结论正确的是（多选）\n\nA. $f(x)$ 在 $x=1$ 处取极小值\nB. $f(x)$ 在 $(-\\infty,-1)$ 上单调递增\nC. $f(x)$ 的图像关于原点对称\nD. $f(x)$ 有两个极值点',
    type: 'MULTIPLE_CHOICE',
    answer: { parts: [{ order: 0, answer: 'B,C,D' }] },
    explanation: { analysis: "$f'(x)=3x^2-3=3(x+1)(x-1)$。A 错：$x=1$ 处 $f'$ 由负变正，为极小值点但 $f(1)=-2$ 不是极小值表述有误（应为极小值点）；B 对：$x<-1$ 时 $f'(x)>0$，单调递增；C 对：$f(-x)=-f(x)$，奇函数关于原点对称；D 对：$x=\\pm 1$ 为极值点。" },
    difficulty: 3,
    kpName: '函数',
    score: 5,
    subject: 'MATHEMATICS',
  },
  {
    content: '等差数列 $\\{a_n\\}$ 的前 $n$ 项和为 $S_n$，下列结论正确的是（多选）\n\nA. $S_n$ 是关于 $n$ 的二次函数\nB. $\\{a_n\\}$ 为递增数列的充要条件是 $d>0$\nC. 若 $S_m=S_n$（$m\\neq n$），则 $S_{m+n}=0$\nD. $S_n$ 的图像是过原点的抛物线上的点',
    type: 'MULTIPLE_CHOICE',
    answer: { parts: [{ order: 0, answer: 'B,C,D' }] },
    explanation: { analysis: 'A 错：当 $d=0$ 时 $S_n=na_1$ 是一次函数；B 对：$d>0$ 等价于 $a_n$ 递增；C 对：$S_n=\\frac{d}{2}n^2+(a_1-\\frac{d}{2})n$，$S_m=S_n$ 说明对称轴 $n=\\frac{m+n}{2}$，故 $S_{m+n}=0$；D 对：$S_n$ 是 $n$ 的二次式且 $S_0=0$。' },
    difficulty: 3,
    kpName: '数列',
    score: 5,
    subject: 'MATHEMATICS',
  },
]

const chineseQuestions: SeedQuestion[] = [
  {
    content: '下列各句中，加点的成语使用恰当的一项是（  ）\n\nA. 这篇文章观点新颖，论据充分，语言精练，堪称不刊之论\nB. 他在考试中取得了优异成绩，令人侧目而视\nC. 两位老友久别重逢，一见如故，畅谈往事\nD. 这部小说情节跌宕起伏，引人入胜，令人叹为观止',
    type: 'SINGLE_CHOICE',
    answer: { parts: [{ order: 0, answer: 'A' }] },
    explanation: { analysis: 'A 对：不刊之论指不可更改的言论，形容文章或言辞正确无误；B 错：侧目而视含贬义，形容愤怒或畏惧；C 错：一见如故指初次见面，非久别重逢；D 错：叹为观止赞美事物尽善尽美，不用于小说情节。' },
    difficulty: 2,
    kpName: '散文阅读',
    score: 5,
    subject: 'CHINESE',
  },
  {
    content: '下列各句中，没有语病的一项是（  ）\n\nA. 能否坚持实事求是，是做好一切工作的前提\nB. 通过这次学习，使我提高了对语文的认识\nC. 我们要继承和发扬老一辈革命家的优良传统\nD. 为了防止这类事故不再发生，我们必须采取有效措施',
    type: 'SINGLE_CHOICE',
    answer: { parts: [{ order: 0, answer: 'C' }] },
    explanation: { analysis: 'A 错：两面对一面；B 错：缺主语，"通过"和"使"不能同时用；C 对：语法正确；D 错：否定不当，"防止"与"不再"双重否定变肯定。' },
    difficulty: 2,
    kpName: '散文阅读',
    score: 5,
    subject: 'CHINESE',
  },
  {
    content: '补写出下列句子中的空缺部分：\n\n(1) 杜甫《登高》中，写出诗人远离故乡、晚年多病处境的句子是"___，___"。\n(2) 苏轼《念奴娇·赤壁怀古》中，描写赤壁古战场壮丽景色的句子是"___，___，卷起千堆雪"。',
    type: 'FILL_IN_BLANK',
    answer: {
      parts: [
        { order: 0, answer: '万里悲秋常作客', acceptAnswers: ['万里悲秋常作客'] },
        { order: 1, answer: '百年多病独登台', acceptAnswers: ['百年多病独登台'] },
        { order: 2, answer: '乱石穿空', acceptAnswers: ['乱石穿空', '乱石穿孔'] },
        { order: 3, answer: '惊涛拍岸', acceptAnswers: ['惊涛拍岸', '惊涛裂岸'] },
      ],
    },
    explanation: { analysis: '(1) 出自杜甫《登高》颔联，"万里"对"百年"，"悲秋"对"多病"；(2) 出自苏轼《念奴娇·赤壁怀古》，注意"穿空"非"穿孔"。' },
    difficulty: 2,
    kpName: '古诗词鉴赏',
    score: 10,
    subject: 'CHINESE',
  },
  {
    content: '把文言文阅读材料中画横线的句子翻译成现代汉语：\n\n"臣闻地广者粟多，国大者人众，兵强则士勇。"',
    type: 'FILL_IN_BLANK',
    answer: {
      parts: [
        { order: 0, answer: '我听说土地广阔的人粮食多，国家大的人民众，军队强大那么士兵就勇敢。', acceptAnswers: ['我听说土地广阔的人粮食多，国家大的人民众，军队强大那么士兵就勇敢。'] },
      ],
    },
    explanation: { analysis: '关键点：臣=我，闻=听说，者=……的人，则=那么。注意排比句式的对应翻译。' },
    difficulty: 3,
    kpName: '文言文阅读',
    score: 10,
    subject: 'CHINESE',
  },
  {
    content: '阅读下面的材料，根据要求写作。\n\n有人说："人生最重要的不是所站的位置，而是所朝的方向。"也有人说："脚踏实地比仰望星空更重要。"\n\n请结合以上材料，写一篇议论文，谈谈你的思考和感悟。\n\n要求：选准角度，确定立意，明确文体，自拟标题；不要套作，不得抄袭；不少于 800 字。',
    type: 'ESSAY',
    answer: {
      parts: [{
        order: 0,
        answer: '立意方向：方向与行动缺一不可。既要有远大目标指引方向，也要脚踏实地付诸行动。二者相辅相成，方能成就人生。',
        rubric: ['立意明确', '论据充分', '论证严密', '语言流畅', '结构完整'],
      }],
    },
    explanation: { analysis: '本题考查思辨能力，需兼顾"方向"与"行动"两个维度，不可偏废。' },
    difficulty: 4,
    kpName: '议论文写作',
    score: 50,
    subject: 'CHINESE',
  },
]

const chineseComprehensionQuestions: SeedQuestion[] = [
  {
    content: '阅读下面的文字，完成各题。\n\n**史铁生《我与地坛》节选**\n\n地坛离我家很近，我常觉得这中间有着宿命的味道：仿佛这古园就是为了等我，而历尽沧桑在那儿等待了四百多年。\n\n它等待我活到最狂妄的年龄上忽地残废了双腿。四百多年里，它剥蚀了古殿檐头浮夸的琉璃，淡褪了门壁上炫耀的朱红，坍圮了高墙又散落了玉砌雕栏。十五年前的那个下午，我摇着轮椅进入园中，它为一个失魂落魄的人把一切都准备好了。\n\n两条腿残废后的最初几年，我找不到去路，就摇了轮椅总是到它那儿去。园子里蜂儿如一朵小雾稳稳地停在半空；蚂蚁摇头晃脑捋着触须；瓢虫爬得不耐烦了，忽悠一下升空了。满园子都是草木竞相生长的响动，园子荒芜但并不衰败。\n\n我一连几小时专心致志地想关于死的事，也想过我为什么要出生。最后终于弄明白了：一个人，出生了，这就不再是一个可以辩论的问题；死是一件不必急于求成的事，死是一个必然会降临的节日。剩下的就是怎样活的问题了，这怕是活多久就要想它多久了。',
    type: 'COMPREHENSION',
    answer: {
      parts: [
        { order: 0, subContent: '1.（3 分）对"死是一件不必急于求成的事"理解最恰当的一项是（  ）\n\nA. 死亡不可怕，人应期待死亡\nB. 死亡是必然的，应坦然面对\nC. 活着没有意义，不如早点死\nD. 人应珍惜生命，创造价值', answer: 'B', subType: 'SINGLE_CHOICE' },
        { order: 1, subContent: '2.（3 分）下列对文本艺术特色分析不正确的一项是（  ）\n\nA. 运用拟人，将地坛写成有生命的等待者\nB. 比喻生动，如"蜂儿如一朵小雾"\nC. 语言华丽，辞藻丰富，富有感染力\nD. 融叙事、写景、抒情、议论于一体', answer: 'C', subType: 'SINGLE_CHOICE' },
        { order: 2, subContent: '3.（3 分）作者认为园子的特点是"___"（用原文回答）。', answer: '荒芜但并不衰败', acceptAnswers: ['荒芜但并不衰败'], subType: 'FILL_IN_BLANK' },
        { order: 3, subContent: '4.（3 分）作者在园子里思考的核心问题是：关于死的事、___、怎样活的问题。', answer: '我为什么要出生', acceptAnswers: ['我为什么要出生', '为什么要出生'], subType: 'FILL_IN_BLANK' },
        {
          order: 4,
          subContent: '5.（6 分）结合文本，谈谈你对"仿佛这古园就是为了等我"这句话的理解。',
          answer: '①拟人手法，将地坛人格化为等待者，赋予古园以生命和情感；②地坛历经四百多年沧桑与作者人生遭遇形成精神共鸣——同样经历了从辉煌到残损的过程；③地坛是作者的精神避难所，为他"把一切都准备好了"，给予他面对残缺的勇气；④表达作者与地坛宿命般的联系，暗示苦难中蕴含的救赎可能。',
          rubric: ['拟人手法分析', '精神共鸣', '精神避难所', '宿命联系'],
          subType: 'ESSAY',
        },
      ],
    },
    explanation: { analysis: '第1题：B正确，作者以"节日"喻死亡，表达坦然面对生死的态度；第2题：C错误，本文语言质朴沉静而非华丽；第3题：原文"荒芜但并不衰败"；第4题：原文"我为什么要出生"；第5题：需从手法、内容、情感多角度分析。' },
    difficulty: 3,
    kpName: '散文阅读',
    score: 18,
    subject: 'CHINESE',
  },
]

async function clean() {
  await prisma.answerDetail.deleteMany()
  await prisma.answerRecord.deleteMany()
  await prisma.answerSheetLayout.deleteMany()
  await prisma.paperQuestion.deleteMany()
  await prisma.paper.deleteMany()
  await prisma.questionBank.deleteMany()
  await prisma.questionKnowledgePoint.deleteMany()
  await prisma.question.deleteMany()
  await prisma.knowledgePoint.deleteMany()
  await prisma.subjectQuestionType.deleteMany()
  await prisma.teacherClass.deleteMany()
  await prisma.class.deleteMany()
  await prisma.appConfig.deleteMany()
  await prisma.userProfile.deleteMany()
  await prisma.school.deleteMany()
}

async function seedSchools() {
  await prisma.school.createMany({
    data: [
      { id: 1, name: '演示高中', address: '北京市海淀区' },
      { id: 2, name: '实验中学', address: '上海市浦东新区' },
    ],
  })
}

async function seedUsers() {
  const teacher = await prisma.userProfile.create({
    data: { authUserId: DEMO_AUTH_USER_ID, schoolId: 1, role: 'TEACHER', name: '王老师', phone: '13800001001' },
  })

  const xiaoyang = await prisma.userProfile.create({
    data: { authUserId: DEMO_AUTH_USER_ID, schoolId: 1, role: 'STUDENT', name: '小杨', studentNumber: '2026000', className: '高三1班', phone: '13900001000' },
  })

  const adminAsTeacher = await prisma.userProfile.create({
    data: { authUserId: DEMO_AUTH_USER_ID, schoolId: 1, role: 'SCHOOL_ADMIN', name: '蒋主任', phone: '13800001002' },
  })

  const superAdmin = await prisma.userProfile.create({
    data: { authUserId: DEMO_AUTH_USER_ID, schoolId: 1, role: 'SUPER_ADMIN', name: '一号超管' },
  })

  const extraTeacher1 = await prisma.userProfile.create({
    data: { authUserId: EXTRA_TEACHER_AUTHS[0], schoolId: 1, role: 'TEACHER', name: '李老师', phone: '13800001003' },
  })
  const extraTeacher2 = await prisma.userProfile.create({
    data: { authUserId: EXTRA_TEACHER_AUTHS[1], schoolId: 1, role: 'TEACHER', name: '张老师', phone: '13800001004' },
  })

  const disabledTeacher = await prisma.userProfile.create({
    data: { authUserId: DISABLED_TEACHER_AUTH, schoolId: 1, role: 'TEACHER', name: '孙老师', phone: '13800001005', disabled: true },
  })

  const chineseTeacher = await prisma.userProfile.create({
    data: { authUserId: CHINESE_TEACHER_AUTH, schoolId: 1, role: 'TEACHER', name: '陈老师', phone: '13800001006' },
  })

  const studentIds: string[] = []
  const studentNames = ['学生甲', '学生乙', '学生丙', '学生丁', '学生戊', '学生己', '学生庚', '学生辛', '学生壬', '学生癸']
  const studentPhones = ['13900001001', '13900001002', '13900001003', '13900001004', '13900001005', '13900001006', '13900001007', '13900001008', '13900001009', '13900001010']
  for (let i = 0; i < 10; i++) {
    const student = await prisma.userProfile.create({
      data: {
        authUserId: STUDENT_IDS[i],
        schoolId: 1,
        role: 'STUDENT',
        name: studentNames[i],
        studentNumber: `2026${String(i + 1).padStart(3, '0')}`,
        className: i < 5 ? '高三1班' : '高三2班',
        phone: studentPhones[i],
      },
    })
    studentIds.push(student.id)
  }

  await prisma.teacherClass.createMany({
    data: [
      { teacherId: teacher.id, className: '高三1班', subject: 'MATHEMATICS' },
      { teacherId: teacher.id, className: '高三2班', subject: 'MATHEMATICS' },
      { teacherId: adminAsTeacher.id, className: '高三1班', subject: 'MATHEMATICS' },
      { teacherId: extraTeacher1.id, className: '高三1班', subject: 'BIOLOGY' },
      { teacherId: extraTeacher1.id, className: '高三2班', subject: 'BIOLOGY' },
      { teacherId: extraTeacher2.id, className: '高三1班', subject: 'MATHEMATICS' },
      { teacherId: chineseTeacher.id, className: '高三1班', subject: 'CHINESE' },
      { teacherId: chineseTeacher.id, className: '高三2班', subject: 'CHINESE' },
    ],
  })

  const school2Teacher = await prisma.userProfile.create({
    data: { authUserId: SCHOOL2_TEACHER_AUTH, schoolId: 2, role: 'TEACHER', name: '赵老师', phone: '13800002001' },
  })
  const school2Admin = await prisma.userProfile.create({
    data: { authUserId: SCHOOL2_ADMIN_AUTH, schoolId: 2, role: 'SCHOOL_ADMIN', name: '钱主任', phone: '13800002002' },
  })
  const school2BioTeacher = await prisma.userProfile.create({
    data: { authUserId: SCHOOL2_BIO_TEACHER_AUTH, schoolId: 2, role: 'TEACHER', name: '周老师', phone: '13800002003' },
  })

  const school2StudentIds: string[] = []
  const school2StudentData = [
    { name: '李四', sn: '2026001', cls: '高三1班', phone: '13900002001' },
    { name: '周同学', sn: '2026002', cls: '高三1班', phone: '13900002002' },
    { name: '吴同学', sn: '2026003', cls: '高三1班', phone: '13900002003' },
    { name: '郑同学', sn: '2026004', cls: '高三2班', phone: '13900002004' },
    { name: '王同学', sn: '2026005', cls: '高三2班', phone: '13900002005' },
  ]
  for (let i = 0; i < school2StudentData.length; i++) {
    const s = school2StudentData[i]
    const student = await prisma.userProfile.create({
      data: { authUserId: SCHOOL2_STUDENT_AUTHS[i], schoolId: 2, role: 'STUDENT', name: s.name, studentNumber: s.sn, className: s.cls, phone: s.phone },
    })
    school2StudentIds.push(student.id)
  }

  const school2DisabledStudent = await prisma.userProfile.create({
    data: { authUserId: SCHOOL2_DISABLED_STUDENT_AUTH, schoolId: 2, role: 'STUDENT', name: '冯同学', studentNumber: '2026006', className: '高三2班', phone: '13900002006', disabled: true },
  })

  await prisma.teacherClass.createMany({
    data: [
      { teacherId: school2Teacher.id, className: '高三1班', subject: 'MATHEMATICS' },
      { teacherId: school2Teacher.id, className: '高三2班', subject: 'MATHEMATICS' },
      { teacherId: school2BioTeacher.id, className: '高三1班', subject: 'BIOLOGY' },
      { teacherId: school2BioTeacher.id, className: '高三2班', subject: 'BIOLOGY' },
    ],
  })

  return {
    teacherId: teacher.id,
    xiaoyangId: xiaoyang.id,
    adminAsTeacherId: adminAsTeacher.id,
    superAdminId: superAdmin.id,
    extraTeacher1Id: extraTeacher1.id,
    extraTeacher2Id: extraTeacher2.id,
    disabledTeacherId: disabledTeacher.id,
    chineseTeacherId: chineseTeacher.id,
    studentIds,
    school2TeacherId: school2Teacher.id,
    school2AdminId: school2Admin.id,
    school2BioTeacherId: school2BioTeacher.id,
    school2StudentIds,
    school2DisabledStudentId: school2DisabledStudent.id,
  }
}

async function seedClasses(users: {
  teacherId: string
  school2TeacherId: string
}) {
  await prisma.class.createMany({
    data: [
      { schoolId: 1, name: '高三1班', headTeacherId: users.teacherId },
      { schoolId: 1, name: '高三2班', headTeacherId: users.teacherId },
      { schoolId: 2, name: '高三1班', headTeacherId: users.school2TeacherId },
      { schoolId: 2, name: '高三2班', headTeacherId: users.school2TeacherId },
    ],
  })
}

async function seedMathKnowledgePoints() {
  const tree = {
    代数: ['函数', '数列', '不等式'],
    几何: ['三角函数', '立体几何', '解析几何'],
    概率统计: ['概率', '统计'],
    微积分: ['导数', '积分'],
  } as const

  const root = await prisma.knowledgePoint.create({
    data: { subject: 'MATHEMATICS', name: '数学', level: 1 },
  })

  const created: Record<string, number> = {}
  for (const [l2Name, l3Names] of Object.entries(tree)) {
    const l2 = await prisma.knowledgePoint.create({
      data: { subject: 'MATHEMATICS', name: l2Name, level: 2, parentId: root.id },
    })
    for (const l3Name of l3Names) {
      const l3 = await prisma.knowledgePoint.create({
        data: { subject: 'MATHEMATICS', name: l3Name, level: 3, parentId: l2.id },
      })
      created[l3Name] = l3.id
    }
  }
  return created
}

async function seedBiologyKnowledgePoints() {
  const tree = {
    细胞: ['细胞结构', '细胞代谢'],
    遗传: ['DNA', '基因表达'],
  } as const

  const root = await prisma.knowledgePoint.create({
    data: { subject: 'BIOLOGY', name: '生物', level: 1 },
  })

  const created: Record<string, number> = {}
  for (const [l2Name, l3Names] of Object.entries(tree)) {
    const l2 = await prisma.knowledgePoint.create({
      data: { subject: 'BIOLOGY', name: l2Name, level: 2, parentId: root.id },
    })
    for (const l3Name of l3Names) {
      const l3 = await prisma.knowledgePoint.create({
        data: { subject: 'BIOLOGY', name: l3Name, level: 3, parentId: l2.id },
      })
      created[l3Name] = l3.id
    }
  }
  return created
}

async function seedChineseKnowledgePoints() {
  const tree = {
    现代文阅读: ['散文阅读', '议论文阅读'],
    古诗文: ['文言文阅读', '古诗词鉴赏'],
    写作: ['议论文写作', '记叙文写作'],
  } as const

  const root = await prisma.knowledgePoint.create({
    data: { subject: 'CHINESE', name: '语文', level: 1 },
  })

  const created: Record<string, number> = {}
  for (const [l2Name, l3Names] of Object.entries(tree)) {
    const l2 = await prisma.knowledgePoint.create({
      data: { subject: 'CHINESE', name: l2Name, level: 2, parentId: root.id },
    })
    for (const l3Name of l3Names) {
      const l3 = await prisma.knowledgePoint.create({
        data: { subject: 'CHINESE', name: l3Name, level: 3, parentId: l2.id },
      })
      created[l3Name] = l3.id
    }
  }
  return created
}

function getCorrectAnswer(q: SeedQuestion): string {
  const parts = (q.answer as { parts: Array<{ answer: string }> }).parts
  if (q.type === 'FILL_IN_BLANK') {
    return parts.map((p) => p.answer).join('；')
  }
  return parts[0].answer
}

function getWrongChoice(correct: string): string {
  if (correct.includes(',')) {
    const options = ['A', 'B', 'C', 'D']
    const correctSet = new Set(correct.split(','))
    const wrong = options.filter((o) => !correctSet.has(o))
    return wrong.slice(0, 2).join(',')
  }
  const options = ['A', 'B', 'C', 'D']
  return options.find((o) => o !== correct) || 'A'
}

async function createOneQuestion(
  q: SeedQuestion,
  kpIds: Record<string, number>,
  schoolId: number,
  creatorId: string,
  status: 'DRAFT' | 'PENDING_REVIEW' | 'PUBLISHED',
  bankScopes: Array<{ scopeType: 'PERSONAL' | 'SCHOOL' | 'PUBLIC'; scopeId: string; addedBy: string }>,
  rejectReason?: string,
) {
  const contentPlain = q.content.replace(/\$[^$]+\$/g, '[公式]').replace(/\n/g, ' ')
  return prisma.question.create({
    data: {
      schoolId,
      subject: q.subject,
      questionType: q.type,
      status,
      content: q.content,
      contentPlain,
      answer: q.answer,
      explanation: q.explanation,
      difficulty: q.difficulty,
      source: '演示题库',
      creatorId,
      rejectReason: rejectReason ?? null,
      knowledgePoints: { create: [{ knowledgePointId: kpIds[q.kpName] }] },
      questionBanks: { create: bankScopes },
    },
  })
}

async function seedAllQuestions(
  mathKpIds: Record<string, number>,
  bioKpIds: Record<string, number>,
  chineseKpIds: Record<string, number>,
  teacherId: string,
  superAdminId: string,
  school2TeacherId: string,
  school2BioTeacherId: string,
  chineseTeacherId: string,
) {
  const createdMath: Array<{ id: string; seedData: SeedQuestion; score: number }> = []
  for (let i = 0; i < mathQuestions.length; i++) {
    const q = mathQuestions[i]
    const isPublicBank = i < 3
    const isPendingReview = i >= 3 && i < 5
    const bankData: Array<{ scopeType: 'PERSONAL' | 'SCHOOL' | 'PUBLIC'; scopeId: string; addedBy: string }> = [
      { scopeType: 'PERSONAL', scopeId: teacherId, addedBy: teacherId },
    ]
    if (isPublicBank) {
      bankData.push({ scopeType: 'PUBLIC', scopeId: '', addedBy: superAdminId })
    } else if (!isPendingReview) {
      bankData.push({ scopeType: 'SCHOOL', scopeId: '1', addedBy: teacherId })
    }
    const created = await createOneQuestion(q, mathKpIds, 1, isPublicBank ? superAdminId : teacherId, isPendingReview ? 'PENDING_REVIEW' : 'PUBLISHED', bankData)
    createdMath.push({ id: created.id, seedData: q, score: q.score })
  }

  for (const q of draftMathQuestions) {
    const bankData: Array<{ scopeType: 'PERSONAL' | 'SCHOOL' | 'PUBLIC'; scopeId: string; addedBy: string }> = [
      { scopeType: 'PERSONAL', scopeId: teacherId, addedBy: teacherId },
    ]
    const created = await createOneQuestion(q, mathKpIds, 1, teacherId, 'DRAFT', bankData)
    createdMath.push({ id: created.id, seedData: q, score: q.score })
  }

  for (const q of schoolPendingMathQuestions) {
    const bankData: Array<{ scopeType: 'PERSONAL' | 'SCHOOL' | 'PUBLIC'; scopeId: string; addedBy: string }> = [
      { scopeType: 'PERSONAL', scopeId: teacherId, addedBy: teacherId },
    ]
    const created = await createOneQuestion(q, mathKpIds, 1, teacherId, 'PENDING_REVIEW', bankData)
    createdMath.push({ id: created.id, seedData: q, score: q.score })
  }

  for (const q of mathMultiChoiceQuestions) {
    const bankData: Array<{ scopeType: 'PERSONAL' | 'SCHOOL' | 'PUBLIC'; scopeId: string; addedBy: string }> = [
      { scopeType: 'PERSONAL', scopeId: teacherId, addedBy: teacherId },
      { scopeType: 'SCHOOL', scopeId: '1', addedBy: teacherId },
    ]
    const created = await createOneQuestion(q, mathKpIds, 1, teacherId, 'PUBLISHED', bankData)
    createdMath.push({ id: created.id, seedData: q, score: q.score })
  }

  const createdBio: Array<{ id: string; seedData: SeedQuestion; score: number }> = []
  for (const q of biologyQuestions) {
    const bankData: Array<{ scopeType: 'PERSONAL' | 'SCHOOL' | 'PUBLIC'; scopeId: string; addedBy: string }> = [
      { scopeType: 'PERSONAL', scopeId: teacherId, addedBy: teacherId },
      { scopeType: 'SCHOOL', scopeId: '1', addedBy: teacherId },
    ]
    const created = await createOneQuestion(q, bioKpIds, 1, teacherId, 'PUBLISHED', bankData)
    createdBio.push({ id: created.id, seedData: q, score: q.score })
  }

  const createdSchool2: Array<{ id: string; seedData: SeedQuestion; score: number }> = []
  for (const q of school2MathQuestions) {
    const bankData: Array<{ scopeType: 'PERSONAL' | 'SCHOOL' | 'PUBLIC'; scopeId: string; addedBy: string }> = [
      { scopeType: 'PERSONAL', scopeId: school2TeacherId, addedBy: school2TeacherId },
      { scopeType: 'SCHOOL', scopeId: '2', addedBy: school2TeacherId },
    ]
    const created = await createOneQuestion(q, mathKpIds, 2, school2TeacherId, 'PUBLISHED', bankData)
    createdSchool2.push({ id: created.id, seedData: q, score: q.score })
  }

  const createdPublicBio: Array<{ id: string; seedData: SeedQuestion; score: number }> = []
  for (const q of publicBiologyQuestions) {
    const bankData: Array<{ scopeType: 'PERSONAL' | 'SCHOOL' | 'PUBLIC'; scopeId: string; addedBy: string }> = [
      { scopeType: 'PUBLIC', scopeId: '', addedBy: superAdminId },
    ]
    const created = await createOneQuestion(q, bioKpIds, 1, superAdminId, 'PUBLISHED', bankData)
    createdPublicBio.push({ id: created.id, seedData: q, score: q.score })
  }

  const createdPendingPublic: Array<{ id: string; seedData: SeedQuestion; score: number }> = []
  for (let i = 0; i < pendingReviewForPublicQuestions.length; i++) {
    const q = pendingReviewForPublicQuestions[i]
    const isSchool1 = q.subject === 'MATHEMATICS'
    const creatorId = isSchool1 ? teacherId : school2BioTeacherId
    const sId = isSchool1 ? 1 : 2
    const bankData: Array<{ scopeType: 'PERSONAL' | 'SCHOOL' | 'PUBLIC'; scopeId: string; addedBy: string }> = [
      { scopeType: 'PERSONAL', scopeId: creatorId, addedBy: creatorId },
    ]
    const kpIds = q.subject === 'MATHEMATICS' ? mathKpIds : bioKpIds
    const created = await createOneQuestion(q, kpIds, sId, creatorId, 'PENDING_REVIEW', bankData)
    createdPendingPublic.push({ id: created.id, seedData: q, score: q.score })
  }

  const createdRejected: Array<{ id: string; seedData: SeedQuestion; score: number }> = []
  for (const q of rejectedQuestions) {
    const bankData: Array<{ scopeType: 'PERSONAL' | 'SCHOOL' | 'PUBLIC'; scopeId: string; addedBy: string }> = [
      { scopeType: 'PERSONAL', scopeId: teacherId, addedBy: teacherId },
    ]
    const created = await createOneQuestion(q, mathKpIds, 1, teacherId, 'DRAFT', bankData, '题目条件不完整，缺少复数虚部信息，请补充后重新提交。')
    createdRejected.push({ id: created.id, seedData: q, score: q.score })
  }

  const createdSchool2Bio: Array<{ id: string; seedData: SeedQuestion; score: number }> = []
  for (const q of school2BiologyQuestions) {
    const bankData: Array<{ scopeType: 'PERSONAL' | 'SCHOOL' | 'PUBLIC'; scopeId: string; addedBy: string }> = [
      { scopeType: 'PERSONAL', scopeId: school2BioTeacherId, addedBy: school2BioTeacherId },
      { scopeType: 'SCHOOL', scopeId: '2', addedBy: school2BioTeacherId },
    ]
    const created = await createOneQuestion(q, bioKpIds, 2, school2BioTeacherId, 'PUBLISHED', bankData)
    createdSchool2Bio.push({ id: created.id, seedData: q, score: q.score })
  }

  const createdChinese: Array<{ id: string; seedData: SeedQuestion; score: number }> = []
  for (const q of chineseQuestions) {
    const bankData: Array<{ scopeType: 'PERSONAL' | 'SCHOOL' | 'PUBLIC'; scopeId: string; addedBy: string }> = [
      { scopeType: 'PERSONAL', scopeId: chineseTeacherId, addedBy: chineseTeacherId },
      { scopeType: 'SCHOOL', scopeId: '1', addedBy: chineseTeacherId },
    ]
    const created = await createOneQuestion(q, chineseKpIds, 1, chineseTeacherId, 'PUBLISHED', bankData)
    createdChinese.push({ id: created.id, seedData: q, score: q.score })
  }

  const createdChineseComp: Array<{ id: string; seedData: SeedQuestion; score: number }> = []
  for (const q of chineseComprehensionQuestions) {
    const bankData: Array<{ scopeType: 'PERSONAL' | 'SCHOOL' | 'PUBLIC'; scopeId: string; addedBy: string }> = [
      { scopeType: 'PERSONAL', scopeId: chineseTeacherId, addedBy: chineseTeacherId },
      { scopeType: 'SCHOOL', scopeId: '1', addedBy: chineseTeacherId },
    ]
    const created = await createOneQuestion(q, chineseKpIds, 1, chineseTeacherId, 'PUBLISHED', bankData)
    createdChineseComp.push({ id: created.id, seedData: q, score: q.score })
  }

  return { createdMath, createdBio, createdSchool2, createdPublicBio, createdPendingPublic, createdRejected, createdSchool2Bio, createdChinese, createdChineseComp }
}

async function createPaperWithLayout(
  schoolId: number,
  title: string,
  subject: 'MATHEMATICS' | 'BIOLOGY' | 'CHINESE',
  creatorId: string,
  questions: Array<{ id: string; seedData: SeedQuestion; score: number }>,
) {
  const totalScore = questions.reduce((s, q) => s + q.score, 0)
  const paper = await prisma.paper.create({
    data: {
      schoolId,
      title,
      subject,
      totalScore,
      creatorId,
      paperQuestions: {
        create: questions.map((q, i) => ({
          questionId: q.id,
          sortOrder: i + 1,
          score: q.score,
          isObjective: q.seedData.type === 'SINGLE_CHOICE' || q.seedData.type === 'MULTIPLE_CHOICE' || q.seedData.type === 'FILL_IN_BLANK',
        })),
      },
    },
    include: { paperQuestions: true },
  })

  const layoutJson = generateLayout(
    paper.paperQuestions.map((pq) => ({
      questionId: pq.questionId,
      sortOrder: pq.sortOrder,
      isObjective: pq.isObjective,
      score: pq.score,
    })),
  )
  const layoutHash = computeLayoutHash(layoutJson)

  await prisma.answerSheetLayout.create({
    data: {
      schoolId,
      paperId: paper.id,
      layout: layoutJson as unknown as Prisma.InputJsonValue,
      layoutHash,
    },
  })

  return { paperId: paper.id, totalScore }
}

async function seedPapers(
  teacherId: string,
  extraTeacher1Id: string,
  createdMath: Array<{ id: string; seedData: SeedQuestion; score: number }>,
  createdBio: Array<{ id: string; seedData: SeedQuestion; score: number }>,
  createdSchool2: Array<{ id: string; seedData: SeedQuestion; score: number }>,
  createdSchool2Bio: Array<{ id: string; seedData: SeedQuestion; score: number }>,
  createdChinese: Array<{ id: string; seedData: SeedQuestion; score: number }>,
  createdChineseComp: Array<{ id: string; seedData: SeedQuestion; score: number }>,
  school2TeacherId: string,
  school2BioTeacherId: string,
  chineseTeacherId: string,
) {
  const publishedMath = createdMath.filter((q) => q.seedData.subject === 'MATHEMATICS' && ![...draftMathQuestions, ...schoolPendingMathQuestions].some(dq => dq.content === q.seedData.content))

  const mathPaper1 = await createPaperWithLayout(1, '高三数学月考（一）', 'MATHEMATICS', teacherId, publishedMath)
  const mathPaper2 = await createPaperWithLayout(1, '高三数学月考（二）', 'MATHEMATICS', teacherId, publishedMath.slice(0, 10))
  const mathPaper3 = await createPaperWithLayout(1, '高三数学期中考试', 'MATHEMATICS', teacherId, [0, 1, 3, 4, 5, 6, 8, 9, 10, 12].map((i) => publishedMath[i]).filter(Boolean) as Array<{ id: string; seedData: SeedQuestion; score: number }>)

  const bioPaper1 = await createPaperWithLayout(1, '高三生物月考（一）', 'BIOLOGY', extraTeacher1Id, createdBio)
  const bioPaper2 = await createPaperWithLayout(1, '高三生物月考（二）', 'BIOLOGY', extraTeacher1Id, [createdBio[0], createdBio[1], createdBio[2], createdBio[4]])
  const bioPaper3 = await createPaperWithLayout(1, '高三生物期中考试', 'BIOLOGY', extraTeacher1Id, [createdBio[1], createdBio[3], createdBio[4], createdBio[5]])

  const school2Paper = await createPaperWithLayout(2, '实验中学 - 高三数学月考', 'MATHEMATICS', school2TeacherId, createdSchool2)
  const school2BioPaper = await createPaperWithLayout(2, '实验中学 - 高三生物月考', 'BIOLOGY', school2BioTeacherId, createdSchool2Bio)

  const allChinese = [...createdChinese, ...createdChineseComp]
  const chinesePaper1 = await createPaperWithLayout(1, '高三语文月考（一）', 'CHINESE', chineseTeacherId, allChinese)
  const chinesePaper2 = await createPaperWithLayout(1, '高三语文期中考试', 'CHINESE', chineseTeacherId, [createdChinese[0], createdChinese[1], createdChinese[2], createdChinese[3], ...createdChineseComp])

  const mathPaper4 = await createPaperWithLayout(1, '高三数学周测（一）', 'MATHEMATICS', teacherId, publishedMath.slice(0, 8))
  const chinesePaper3 = await createPaperWithLayout(1, '高三语文周测（一）', 'CHINESE', chineseTeacherId, [createdChinese[0], createdChinese[1], createdChinese[2], ...createdChineseComp])

  return {
    mathPaper1, mathPaper2, mathPaper3, mathPaper4,
    bioPaper1, bioPaper2, bioPaper3,
    school2Paper, school2BioPaper,
    chinesePaper1, chinesePaper2, chinesePaper3,
  }
}

async function createAnswerRecordWithDetails(params: {
  schoolId: number
  paperId: string
  totalScore: number
  studentId: string
  studentName: string
  studentNumber: string
  questions: Array<{ id: string; seedData: SeedQuestion; score: number }>
  wrongSpecs: WrongSpec[]
  recordScoreStatus: 'FINAL' | 'PENDING_REVIEW'
  recordStatus?: 'PENDING' | 'GRADING' | 'COMPLETED'
  imageUrl?: string
  createdAt: Date
}) {
  const { schoolId, paperId, totalScore, studentId, studentName, studentNumber, questions, wrongSpecs, recordScoreStatus, recordStatus, imageUrl, createdAt } = params
  const status = recordStatus ?? 'COMPLETED'

  const record = await prisma.answerRecord.create({
    data: {
      schoolId,
      paperId,
      studentId,
      studentName,
      studentNumber,
      totalScore: 0,
      fullScore: totalScore,
      status,
      scoreStatus: recordScoreStatus,
      gradedAt: status === 'COMPLETED' ? new Date(createdAt.getTime() + 86400000) : null,
      imageUrl: imageUrl ?? null,
      createdAt,
    },
  })

  if (status === 'PENDING') {
    await prisma.answerRecord.update({
      where: { id: record.id },
      data: { totalScore: 0 },
    })
    return record.id
  }

  let actualTotal = 0
  const details: Array<Prisma.AnswerDetailCreateManyInput> = []

  for (let i = 0; i < questions.length; i++) {
    const q = questions[i]
    const correct = getCorrectAnswer(q.seedData)
    const wrongSpec = wrongSpecs.find((w) => w.questionIndex === i)

    if (wrongSpec) {
      actualTotal += wrongSpec.score
      details.push({
        answerRecordId: record.id,
        questionId: q.id,
        studentAnswer: wrongSpec.studentAnswer,
        isCorrect: wrongSpec.isCorrect,
        score: wrongSpec.score,
        fullScore: q.score,
        scoreStatus: wrongSpec.scoreStatus ?? 'FINAL',
        aiComment: wrongSpec.aiComment ?? (q.seedData.type === 'SHORT_ANSWER' && wrongSpec.isCorrect === null ? '部分正确，需复核。' : null),
        needsReview: wrongSpec.needsReview ?? false,
        mastered: wrongSpec.mastered ?? false,
        regionImageUrl: wrongSpec.regionImageUrl ?? null,
      })
    } else {
      actualTotal += q.score
      details.push({
        answerRecordId: record.id,
        questionId: q.id,
        studentAnswer: correct,
        isCorrect: true,
        score: q.score,
        fullScore: q.score,
        scoreStatus: 'FINAL',
        aiComment: q.seedData.type === 'SHORT_ANSWER' || q.seedData.type === 'ESSAY' || q.seedData.type === 'COMPREHENSION' ? '解答过程完整，答案正确。' : null,
        needsReview: false,
        mastered: false,
        regionImageUrl: null,
      })
    }
  }

  await prisma.answerDetail.createMany({ data: details })
  await prisma.answerRecord.update({
    where: { id: record.id },
    data: { totalScore: actualTotal },
  })

  return record.id
}

async function seedXiaoYangRecords(
  xiaoyangId: string,
  papers: {
    mathPaper1: { paperId: string; totalScore: number }
    mathPaper2: { paperId: string; totalScore: number }
    mathPaper3: { paperId: string; totalScore: number }
    mathPaper4: { paperId: string; totalScore: number }
    bioPaper1: { paperId: string; totalScore: number }
    bioPaper2: { paperId: string; totalScore: number }
    bioPaper3: { paperId: string; totalScore: number }
    chinesePaper1: { paperId: string; totalScore: number }
    chinesePaper2: { paperId: string; totalScore: number }
    chinesePaper3: { paperId: string; totalScore: number }
  },
  createdMath: Array<{ id: string; seedData: SeedQuestion; score: number }>,
  createdBio: Array<{ id: string; seedData: SeedQuestion; score: number }>,
  createdChinese: Array<{ id: string; seedData: SeedQuestion; score: number }>,
  createdChineseComp: Array<{ id: string; seedData: SeedQuestion; score: number }>,
) {
  const publishedMath = createdMath.filter((q) => q.seedData.subject === 'MATHEMATICS' && ![...draftMathQuestions, ...schoolPendingMathQuestions].some(dq => dq.content === q.seedData.content))
  const math2Questions = publishedMath.slice(0, 10)
  const math3Indices = [0, 1, 3, 4, 5, 6, 8, 9, 10, 12]
  const math3Questions = math3Indices.map((i) => publishedMath[i]).filter(Boolean) as Array<{ id: string; seedData: SeedQuestion; score: number }>

  await createAnswerRecordWithDetails({
    schoolId: 1,
    paperId: papers.mathPaper1.paperId,
    totalScore: papers.mathPaper1.totalScore,
    studentId: xiaoyangId,
    studentName: '小杨',
    studentNumber: '2026000',
    questions: publishedMath,
    wrongSpecs: [
      { questionIndex: 0, studentAnswer: getWrongChoice(getCorrectAnswer(publishedMath[0].seedData)), score: 0, isCorrect: false },
      { questionIndex: 2, studentAnswer: '2<x<3', score: 2, isCorrect: null, mastered: true },
      { questionIndex: 5, studentAnswer: getWrongChoice(getCorrectAnswer(publishedMath[5].seedData)), score: 0, isCorrect: false },
      { questionIndex: 8, studentAnswer: 'x>2', score: 2, isCorrect: null },
      { questionIndex: 9, studentAnswer: '求导有误，未完成', score: 6, isCorrect: null, needsReview: true, aiComment: 'AI 置信度较低（缺关键步骤），建议人工复核。' },
      { questionIndex: 10, studentAnswer: getWrongChoice(getCorrectAnswer(publishedMath[10].seedData)), score: 0, isCorrect: false, mastered: true },
      { questionIndex: 12, studentAnswer: '计算有误', score: 5, isCorrect: null },
    ],
    recordScoreStatus: 'FINAL',
    imageUrl: '/demo/answer-sheets/math-exam1-xiaoyang.jpg',
    createdAt: EXAM_DATES[0],
  })

  await createAnswerRecordWithDetails({
    schoolId: 1,
    paperId: papers.mathPaper2.paperId,
    totalScore: papers.mathPaper2.totalScore,
    studentId: xiaoyangId,
    studentName: '小杨',
    studentNumber: '2026000',
    questions: math2Questions,
    wrongSpecs: [
      { questionIndex: 5, studentAnswer: getWrongChoice(getCorrectAnswer(math2Questions[5].seedData)), score: 0, isCorrect: false },
      { questionIndex: 7, studentAnswer: '部分过程正确', score: 8, isCorrect: null, aiComment: '解题思路正确，但中间步骤有误。' },
      { questionIndex: 8, studentAnswer: '4/12', score: 4, isCorrect: null },
    ],
    recordScoreStatus: 'FINAL',
    imageUrl: '/demo/answer-sheets/math-exam2-xiaoyang.jpg',
    createdAt: EXAM_DATES[1],
  })

  await createAnswerRecordWithDetails({
    schoolId: 1,
    paperId: papers.mathPaper3.paperId,
    totalScore: papers.mathPaper3.totalScore,
    studentId: xiaoyangId,
    studentName: '小杨',
    studentNumber: '2026000',
    questions: math3Questions,
    wrongSpecs: [
      { questionIndex: 4, studentAnswer: getWrongChoice(getCorrectAnswer(math3Questions[4].seedData)), score: 0, isCorrect: false },
      { questionIndex: 7, studentAnswer: '计算过程有误', score: 10, isCorrect: null, aiComment: '方法正确但计算失误。' },
    ],
    recordScoreStatus: 'FINAL',
    imageUrl: '/demo/answer-sheets/math-midterm-xiaoyang.jpg',
    createdAt: EXAM_DATES[2],
  })

  await createAnswerRecordWithDetails({
    schoolId: 1,
    paperId: papers.bioPaper1.paperId,
    totalScore: papers.bioPaper1.totalScore,
    studentId: xiaoyangId,
    studentName: '小杨',
    studentNumber: '2026000',
    questions: createdBio,
    wrongSpecs: [
      { questionIndex: 0, studentAnswer: getWrongChoice(getCorrectAnswer(createdBio[0].seedData)), score: 0, isCorrect: false },
      { questionIndex: 1, studentAnswer: getWrongChoice(getCorrectAnswer(createdBio[1].seedData)), score: 0, isCorrect: false, mastered: true },
      { questionIndex: 3, studentAnswer: '细胞质；内质网', score: 3, isCorrect: null },
      { questionIndex: 5, studentAnswer: '复制过程描述不完整', score: 4, isCorrect: null, needsReview: true, aiComment: 'AI 置信度较低，建议人工复核。' },
    ],
    recordScoreStatus: 'FINAL',
    createdAt: EXAM_DATES[3],
  })

  await createAnswerRecordWithDetails({
    schoolId: 1,
    paperId: papers.bioPaper2.paperId,
    totalScore: papers.bioPaper2.totalScore,
    studentId: xiaoyangId,
    studentName: '小杨',
    studentNumber: '2026000',
    questions: [createdBio[0], createdBio[1], createdBio[2], createdBio[4]],
    wrongSpecs: [
      { questionIndex: 0, studentAnswer: getWrongChoice(getCorrectAnswer(createdBio[0].seedData)), score: 0, isCorrect: false },
      { questionIndex: 3, studentAnswer: '光反应描述不完整', score: 6, isCorrect: null },
    ],
    recordScoreStatus: 'FINAL',
    createdAt: EXAM_DATES[4],
  })

  await createAnswerRecordWithDetails({
    schoolId: 1,
    paperId: papers.bioPaper3.paperId,
    totalScore: papers.bioPaper3.totalScore,
    studentId: xiaoyangId,
    studentName: '小杨',
    studentNumber: '2026000',
    questions: [createdBio[1], createdBio[3], createdBio[4], createdBio[5]],
    wrongSpecs: [
      { questionIndex: 1, studentAnswer: '核糖体；高尔基体', score: 4, isCorrect: null },
      { questionIndex: 2, studentAnswer: '暗反应描述不完整', score: 7, isCorrect: null },
    ],
    recordScoreStatus: 'PENDING_REVIEW',
    imageUrl: '/demo/answer-sheets/bio-midterm-xiaoyang.jpg',
    createdAt: EXAM_DATES[5],
  })

  const allChinese = [...createdChinese, ...createdChineseComp]

  await createAnswerRecordWithDetails({
    schoolId: 1,
    paperId: papers.chinesePaper1.paperId,
    totalScore: papers.chinesePaper1.totalScore,
    studentId: xiaoyangId,
    studentName: '小杨',
    studentNumber: '2026000',
    questions: allChinese,
    wrongSpecs: [
      { questionIndex: 0, studentAnswer: getWrongChoice(getCorrectAnswer(allChinese[0].seedData)), score: 0, isCorrect: false },
      { questionIndex: 3, studentAnswer: '万里悲秋常作客；百年多病独登楼', score: 6, isCorrect: null, aiComment: '"登台"误写为"登楼"，其余正确。' },
      { questionIndex: 5, studentAnswer: 'B', score: 0, isCorrect: false },
      { questionIndex: 6, studentAnswer: 'A', score: 0, isCorrect: false },
      { questionIndex: 7, studentAnswer: '荒芜', score: 2, isCorrect: null },
    ],
    recordScoreStatus: 'FINAL',
    imageUrl: '/demo/answer-sheets/chinese-exam1-xiaoyang.jpg',
    createdAt: EXAM_DATES[6],
  })

  const chinese2Questions = [createdChinese[0], createdChinese[1], createdChinese[2], createdChinese[3], ...createdChineseComp]
  await createAnswerRecordWithDetails({
    schoolId: 1,
    paperId: papers.chinesePaper2.paperId,
    totalScore: papers.chinesePaper2.totalScore,
    studentId: xiaoyangId,
    studentName: '小杨',
    studentNumber: '2026000',
    questions: chinese2Questions,
    wrongSpecs: [
      { questionIndex: 0, studentAnswer: getWrongChoice(getCorrectAnswer(chinese2Questions[0].seedData)), score: 0, isCorrect: false },
      { questionIndex: 4, studentAnswer: 'B', score: 0, isCorrect: false },
      { questionIndex: 5, studentAnswer: 'A', score: 0, isCorrect: false },
    ],
    recordScoreStatus: 'PENDING_REVIEW',
    imageUrl: '/demo/answer-sheets/chinese-midterm-xiaoyang.jpg',
    createdAt: EXAM_DATES[7],
  })

  const chinese3Questions = [createdChinese[0], createdChinese[1], createdChinese[2], ...createdChineseComp]
  await createAnswerRecordWithDetails({
    schoolId: 1,
    paperId: papers.chinesePaper3.paperId,
    totalScore: papers.chinesePaper3.totalScore,
    studentId: xiaoyangId,
    studentName: '小杨',
    studentNumber: '2026000',
    questions: chinese3Questions,
    wrongSpecs: [],
    recordScoreStatus: 'FINAL',
    recordStatus: 'GRADING',
    createdAt: EXAM_DATES[8],
  })

  const math4Questions = publishedMath.slice(0, 8)
  await createAnswerRecordWithDetails({
    schoolId: 1,
    paperId: papers.mathPaper4.paperId,
    totalScore: papers.mathPaper4.totalScore,
    studentId: xiaoyangId,
    studentName: '小杨',
    studentNumber: '2026000',
    questions: math4Questions,
    wrongSpecs: [],
    recordScoreStatus: 'FINAL',
    recordStatus: 'PENDING',
    createdAt: EXAM_DATES[8],
  })
}

async function seedClassmateRecords(
  studentIds: string[],
  papers: {
    mathPaper1: { paperId: string; totalScore: number }
    mathPaper2: { paperId: string; totalScore: number }
    mathPaper3: { paperId: string; totalScore: number }
    mathPaper4: { paperId: string; totalScore: number }
    bioPaper1: { paperId: string; totalScore: number }
    bioPaper2: { paperId: string; totalScore: number }
    bioPaper3: { paperId: string; totalScore: number }
    chinesePaper1: { paperId: string; totalScore: number }
    chinesePaper2: { paperId: string; totalScore: number }
    chinesePaper3: { paperId: string; totalScore: number }
  },
  createdMath: Array<{ id: string; seedData: SeedQuestion; score: number }>,
  createdBio: Array<{ id: string; seedData: SeedQuestion; score: number }>,
  createdChinese: Array<{ id: string; seedData: SeedQuestion; score: number }>,
  createdChineseComp: Array<{ id: string; seedData: SeedQuestion; score: number }>,
) {
  const publishedMath = createdMath.filter((q) => q.seedData.subject === 'MATHEMATICS' && ![...draftMathQuestions, ...schoolPendingMathQuestions].some(dq => dq.content === q.seedData.content))
  const math2Questions = publishedMath.slice(0, 10)
  const math3Indices = [0, 1, 3, 4, 5, 6, 8, 9, 10, 12]
  const math3Questions = math3Indices.map((i) => publishedMath[i]).filter(Boolean) as Array<{ id: string; seedData: SeedQuestion; score: number }>

  const allChinese = [...createdChinese, ...createdChineseComp]
  const chinese2Questions = [createdChinese[0], createdChinese[1], createdChinese[2], createdChinese[3], ...createdChineseComp]

  const studentNames = ['学生甲', '学生乙', '学生丙', '学生丁', '学生戊', '学生己', '学生庚', '学生辛', '学生壬', '学生癸']
  const studentNumbers = ['2026001', '2026002', '2026003', '2026004', '2026005', '2026006', '2026007', '2026008', '2026009', '2026010']

  const allPaperConfigs = [
    { paper: papers.mathPaper1, questions: publishedMath, dateIdx: 0 },
    { paper: papers.mathPaper2, questions: math2Questions, dateIdx: 1 },
    { paper: papers.mathPaper3, questions: math3Questions, dateIdx: 2 },
    { paper: papers.bioPaper1, questions: createdBio, dateIdx: 3 },
    { paper: papers.bioPaper2, questions: [createdBio[0], createdBio[1], createdBio[2], createdBio[4]], dateIdx: 4 },
    { paper: papers.bioPaper3, questions: [createdBio[1], createdBio[3], createdBio[4], createdBio[5]], dateIdx: 5 },
    { paper: papers.chinesePaper1, questions: allChinese, dateIdx: 6 },
    { paper: papers.chinesePaper2, questions: chinese2Questions, dateIdx: 7 },
  ]

  const wrongPatterns: Array<Array<{ count: number; offset: number }>> = [
    [{ count: 1, offset: 0 }],
    [{ count: 3, offset: 0 }, { count: 1, offset: 2 }],
    [{ count: 2, offset: 1 }],
    [{ count: 3, offset: 0 }, { count: 1, offset: 3 }],
    [{ count: 1, offset: 2 }],
    [{ count: 4, offset: 0 }, { count: 2, offset: 2 }],
    [{ count: 2, offset: 0 }, { count: 1, offset: 3 }],
    [{ count: 1, offset: 1 }],
    [{ count: 3, offset: 1 }, { count: 2, offset: 0 }],
    [{ count: 2, offset: 2 }],
  ]

  for (let s = 0; s < 10; s++) {
    for (let p = 0; p < allPaperConfigs.length; p++) {
      const config = allPaperConfigs[p]
      const pattern = wrongPatterns[s]
      const wrongSpecs: WrongSpec[] = []

      for (const wp of pattern) {
        for (let w = 0; w < wp.count; w++) {
          const idx = (wp.offset + w * 3 + p) % config.questions.length
          if (!wrongSpecs.some((ws) => ws.questionIndex === idx)) {
            const q = config.questions[idx]
            const correct = getCorrectAnswer(q.seedData)
            if (q.seedData.type === 'SINGLE_CHOICE' || q.seedData.type === 'MULTIPLE_CHOICE') {
              wrongSpecs.push({ questionIndex: idx, studentAnswer: getWrongChoice(correct), score: 0, isCorrect: false })
            } else if (q.seedData.type === 'FILL_IN_BLANK') {
              wrongSpecs.push({ questionIndex: idx, studentAnswer: '答案有误', score: Math.floor(q.score * 0.3), isCorrect: null })
            } else {
              wrongSpecs.push({ questionIndex: idx, studentAnswer: '过程不完整', score: Math.floor(q.score * 0.5), isCorrect: null, aiComment: '部分正确。' })
            }
          }
        }
      }

      const isPendingReview = s === 1 && p === 0

      await createAnswerRecordWithDetails({
        schoolId: 1,
        paperId: config.paper.paperId,
        totalScore: config.paper.totalScore,
        studentId: studentIds[s],
        studentName: studentNames[s],
        studentNumber: studentNumbers[s],
        questions: config.questions,
        wrongSpecs,
        recordScoreStatus: isPendingReview ? 'PENDING_REVIEW' : 'FINAL',
        createdAt: EXAM_DATES[config.dateIdx],
      })
    }
  }
}

async function seedSchool2Records(
  school2StudentIds: string[],
  school2Paper: { paperId: string; totalScore: number },
  school2BioPaper: { paperId: string; totalScore: number },
  createdSchool2: Array<{ id: string; seedData: SeedQuestion; score: number }>,
  createdSchool2Bio: Array<{ id: string; seedData: SeedQuestion; score: number }>,
) {
  const studentData = [
    { idx: 0, name: '李四', sn: '2026001', wrongIndices: [1] },
    { idx: 1, name: '周同学', sn: '2026002', wrongIndices: [0, 2, 3] },
    { idx: 2, name: '吴同学', sn: '2026003', wrongIndices: [0, 3] },
    { idx: 3, name: '郑同学', sn: '2026004', wrongIndices: [1, 3] },
    { idx: 4, name: '王同学', sn: '2026005', wrongIndices: [0] },
  ]

  for (const sd of studentData) {
    const wrongSpecs: WrongSpec[] = []
    for (const wi of sd.wrongIndices) {
      const q = createdSchool2[wi]
      const correct = getCorrectAnswer(q.seedData)
      if (q.seedData.type === 'SINGLE_CHOICE') {
        wrongSpecs.push({ questionIndex: wi, studentAnswer: getWrongChoice(correct), score: 0, isCorrect: false })
      } else if (q.seedData.type === 'FILL_IN_BLANK') {
        wrongSpecs.push({ questionIndex: wi, studentAnswer: '答案有误', score: Math.floor(q.score * 0.3), isCorrect: null })
      } else {
        wrongSpecs.push({ questionIndex: wi, studentAnswer: '过程不完整', score: Math.floor(q.score * 0.4), isCorrect: null, aiComment: '部分正确。' })
      }
    }

    await createAnswerRecordWithDetails({
      schoolId: 2,
      paperId: school2Paper.paperId,
      totalScore: school2Paper.totalScore,
      studentId: school2StudentIds[sd.idx],
      studentName: sd.name,
      studentNumber: sd.sn,
      questions: createdSchool2,
      wrongSpecs,
      recordScoreStatus: 'FINAL',
      createdAt: new Date('2026-03-20'),
    })
  }

  const bioStudentData = [
    { idx: 0, name: '李四', sn: '2026001', wrongIndices: [1] },
    { idx: 1, name: '周同学', sn: '2026002', wrongIndices: [0, 2] },
    { idx: 2, name: '吴同学', sn: '2026003', wrongIndices: [2] },
    { idx: 3, name: '郑同学', sn: '2026004', wrongIndices: [0] },
    { idx: 4, name: '王同学', sn: '2026005', wrongIndices: [1, 2] },
  ]

  for (const sd of bioStudentData) {
    const wrongSpecs: WrongSpec[] = []
    for (const wi of sd.wrongIndices) {
      const q = createdSchool2Bio[wi]
      const correct = getCorrectAnswer(q.seedData)
      if (q.seedData.type === 'SINGLE_CHOICE') {
        wrongSpecs.push({ questionIndex: wi, studentAnswer: getWrongChoice(correct), score: 0, isCorrect: false })
      } else if (q.seedData.type === 'FILL_IN_BLANK') {
        wrongSpecs.push({ questionIndex: wi, studentAnswer: '答案有误', score: Math.floor(q.score * 0.3), isCorrect: null })
      } else {
        wrongSpecs.push({ questionIndex: wi, studentAnswer: '过程不完整', score: Math.floor(q.score * 0.5), isCorrect: null, aiComment: '部分正确。' })
      }
    }

    await createAnswerRecordWithDetails({
      schoolId: 2,
      paperId: school2BioPaper.paperId,
      totalScore: school2BioPaper.totalScore,
      studentId: school2StudentIds[sd.idx],
      studentName: sd.name,
      studentNumber: sd.sn,
      questions: createdSchool2Bio,
      wrongSpecs,
      recordScoreStatus: 'FINAL',
      createdAt: new Date('2026-04-05'),
    })
  }
}

async function seedSubjectQuestionTypes() {
  const mappings: Array<{ subject: 'MATHEMATICS' | 'BIOLOGY' | 'CHINESE'; questionType: 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'FILL_IN_BLANK' | 'SHORT_ANSWER' | 'ESSAY' | 'COMPREHENSION' }> = [
    { subject: 'MATHEMATICS', questionType: 'SINGLE_CHOICE' },
    { subject: 'MATHEMATICS', questionType: 'MULTIPLE_CHOICE' },
    { subject: 'MATHEMATICS', questionType: 'FILL_IN_BLANK' },
    { subject: 'MATHEMATICS', questionType: 'SHORT_ANSWER' },
    { subject: 'MATHEMATICS', questionType: 'COMPREHENSION' },
    { subject: 'BIOLOGY', questionType: 'SINGLE_CHOICE' },
    { subject: 'BIOLOGY', questionType: 'MULTIPLE_CHOICE' },
    { subject: 'BIOLOGY', questionType: 'FILL_IN_BLANK' },
    { subject: 'BIOLOGY', questionType: 'SHORT_ANSWER' },
    { subject: 'BIOLOGY', questionType: 'COMPREHENSION' },
    { subject: 'CHINESE', questionType: 'SINGLE_CHOICE' },
    { subject: 'CHINESE', questionType: 'MULTIPLE_CHOICE' },
    { subject: 'CHINESE', questionType: 'FILL_IN_BLANK' },
    { subject: 'CHINESE', questionType: 'ESSAY' },
    { subject: 'CHINESE', questionType: 'COMPREHENSION' },
  ]
  await prisma.subjectQuestionType.createMany({ data: mappings })
}

async function seedAppConfig() {
  await prisma.appConfig.createMany({
    data: [
      {
        schoolId: 1,
        key: 'omr_config_v1',
        value: {
          binarizeMethod: 'fixed',
          fixedThreshold: 128,
          minFilledRatio: 0.15,
          minGapRatio: 0.08,
          cornerMarginRatio: 0.3,
        },
      },
      {
        schoolId: 1,
        key: 'ai_grading_config',
        value: {
          model: 'deepseek-v3',
          temperature: 0.3,
          maxTokens: 2048,
          retryAttempts: 1,
        },
      },
      {
        schoolId: 1,
        key: 'notification_enabled',
        value: true,
      },
      {
        schoolId: 1,
        key: 'school_branding',
        value: {
          themeColor: '#1890ff',
          logoUrl: '/logo-demo.png',
          schoolMotto: '厚德载物，自强不息',
        },
      },
      {
        schoolId: 2,
        key: 'omr_config_v1',
        value: {
          binarizeMethod: 'adaptive',
          fixedThreshold: 140,
          minFilledRatio: 0.12,
          minGapRatio: 0.06,
          cornerMarginRatio: 0.25,
        },
      },
      {
        schoolId: 2,
        key: 'ai_grading_config',
        value: {
          model: 'deepseek-v3',
          temperature: 0.2,
          maxTokens: 1024,
          retryAttempts: 2,
        },
      },
      {
        schoolId: 2,
        key: 'exam_season',
        value: '2026-spring',
      },
    ],
  })
}

async function updateUsageCounts() {
  const paperQuestions = await prisma.paperQuestion.findMany({
    select: { questionId: true },
  })
  const countMap: Record<string, number> = {}
  for (const pq of paperQuestions) {
    countMap[pq.questionId] = (countMap[pq.questionId] || 0) + 1
  }
  for (const [questionId, count] of Object.entries(countMap)) {
    await prisma.question.update({
      where: { id: questionId },
      data: { usageCount: count },
    })
  }
  console.log(`📊 Updated usageCount for ${Object.keys(countMap).length} questions`)
}

async function main() {
  console.log('⏳ Cleaning old data...')
  await clean()

  console.log('🏫 Seeding schools (2)...')
  await seedSchools()

  console.log('👤 Seeding users...')
  const users = await seedUsers()

  console.log('🏫 Seeding classes...')
  await seedClasses(users)

  console.log('🌳 Seeding knowledge points...')
  const mathKpIds = await seedMathKnowledgePoints()
  const bioKpIds = await seedBiologyKnowledgePoints()
  const chineseKpIds = await seedChineseKnowledgePoints()

  console.log('� Seeding subject-question type mappings...')
  await seedSubjectQuestionTypes()

  console.log('�� Seeding questions...')
  const { createdMath, createdBio, createdSchool2, createdPublicBio, createdPendingPublic, createdRejected, createdSchool2Bio, createdChinese, createdChineseComp } = await seedAllQuestions(
    mathKpIds, bioKpIds, chineseKpIds, users.teacherId, users.superAdminId, users.school2TeacherId, users.school2BioTeacherId, users.chineseTeacherId,
  )

  console.log('📄 Seeding papers + layouts...')
  const papers = await seedPapers(users.teacherId, users.extraTeacher1Id, createdMath, createdBio, createdSchool2, createdSchool2Bio, createdChinese, createdChineseComp, users.school2TeacherId, users.school2BioTeacherId, users.chineseTeacherId)

  console.log('📊 Seeding 小杨 answer records (8 papers + PENDING/GRADING)...')
  await seedXiaoYangRecords(users.xiaoyangId, papers, createdMath, createdBio, createdChinese, createdChineseComp)

  console.log('📊 Seeding classmates answer records (5 students × 8 papers)...')
  await seedClassmateRecords(users.studentIds, papers, createdMath, createdBio, createdChinese, createdChineseComp)

  console.log('📊 Seeding school 2 answer records...')
  await seedSchool2Records(users.school2StudentIds, papers.school2Paper, papers.school2BioPaper, createdSchool2, createdSchool2Bio)

  console.log('⚙️ Seeding AppConfig...')
  await seedAppConfig()

  console.log('📊 Updating usageCounts...')
  await updateUsageCounts()

  console.log('✅ Seed done.')
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
