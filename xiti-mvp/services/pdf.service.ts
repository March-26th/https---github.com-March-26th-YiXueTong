import puppeteer, { Browser, Page } from 'puppeteer'

let browserInstance: Browser | null = null

async function getBrowser(): Promise<Browser> {
  if (!browserInstance || !browserInstance.connected) {
    browserInstance = await puppeteer.launch({
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu',
      ],
    })
  }
  return browserInstance
}

export async function generatePdfFromUrl(
  url: string,
  options?: {
    format?: 'A4'
    printBackground?: boolean
    margin?: { top: string; bottom: string; left: string; right: string }
  },
): Promise<Buffer> {
  const browser = await getBrowser()
  const page = await browser.newPage()

  try {
    await page.goto(url, {
      waitUntil: 'networkidle0',
      timeout: 30_000,
    })

    await page.addStyleTag({
      content: `
        @media print {
          * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .print\\:hidden { display: none !important; }
          .ant-message, .ant-notification, .ant-modal-root, .ant-modal-mask {
            display: none !important;
            visibility: hidden !important;
          }
        }
      `,
    })

    await page.evaluate(() => {
      const antElements = document.querySelectorAll(
        '.ant-message, .ant-notification, .ant-modal-root, .ant-modal-mask'
      )
      antElements.forEach((el) => {
        ;(el as HTMLElement).style.display = 'none'
      })
    })

    const pdfBuffer = await page.pdf({
      format: options?.format ?? 'A4',
      printBackground: options?.printBackground ?? true,
      margin: options?.margin ?? { top: '0', bottom: '0', left: '0', right: '0' },
      preferCSSPageSize: true,
    })

    return Buffer.from(pdfBuffer)
  } finally {
    await page.close()
  }
}

export async function generatePdfFromHtml(
  html: string,
  options?: {
    format?: 'A4'
    printBackground?: boolean
    margin?: { top: string; bottom: string; left: string; right: string }
  },
): Promise<Buffer> {
  const browser = await getBrowser()
  const page = await browser.newPage()

  try {
    await page.setContent(html, {
      waitUntil: 'networkidle0',
      timeout: 30_000,
    })

    const pdfBuffer = await page.pdf({
      format: options?.format ?? 'A4',
      printBackground: options?.printBackground ?? true,
      margin: options?.margin ?? { top: '0', bottom: '0', left: '0', right: '0' },
      preferCSSPageSize: true,
    })

    return Buffer.from(pdfBuffer)
  } finally {
    await page.close()
  }
}

export async function generateAnswerSheetPdf(
  paperId: string,
  baseUrl: string,
): Promise<Buffer> {
  const url = `${baseUrl}/dashboard/papers/${paperId}/answer-sheet?mode=print`
  return generatePdfFromUrl(url, {
    format: 'A4',
    printBackground: true,
    margin: { top: '0', bottom: '0', left: '0', right: '0' },
  })
}

export async function generatePaperPdf(
  paperId: string,
  prisma: typeof import('@prisma/client').PrismaClient.prototype,
): Promise<Buffer> {
  const paper = await (prisma as any).paper.findUnique({
    where: { id: paperId },
    include: {
      paperQuestions: {
        orderBy: { sortOrder: 'asc' },
        include: { question: true },
      },
    },
  })
  if (!paper) throw new Error('试卷不存在')

  const questionsHtml = paper.paperQuestions
    .map((pq: any, i: number) => {
      const isComp = pq.question.questionType === 'COMPREHENSION'
      const parts = isComp ? (pq.question.answer as { parts: Array<{ order: number; subContent?: string; answer: string; subType?: string; score?: number }> })?.parts ?? [] : []
      const subHtml = isComp
        ? parts.map((p, j) => `
          <div style="margin: 8px 0 0 16px; padding-left: 12px; border-left: 2px solid #ddd;">
            <div style="font-size: 12px; color: #666;">第 ${j + 1} 题${p.subType ? ` (${p.subType})` : ''}${p.score ? ` ${p.score}分` : ''}</div>
            <div style="font-size: 13px; line-height: 1.8;">${p.subContent ?? ''}</div>
            <div style="margin-top: 4px; padding: 4px 8px; background: #f5f5f5; border-radius: 4px; font-size: 12px;">
              <strong>答案：</strong>${p.answer}
            </div>
          </div>
        `).join('')
        : ''
      return `
    <div style="margin-bottom: 20px; page-break-inside: avoid;">
      <h3 style="margin: 0 0 8px 0; font-size: 14px;">
        ${i + 1}. (${pq.score}分)
      </h3>
      <div style="font-size: 13px; line-height: 1.8;">
        ${pq.question.content}
      </div>
      ${subHtml}
      ${!isComp ? `<div style="margin-top: 8px; padding: 8px; background: #f5f5f5; border-radius: 4px; font-size: 12px;">
        <strong>答案：</strong>
        ${JSON.stringify(pq.question.answer)}
      </div>` : ''}
    </div>
  `
    })
    .join('')

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.45/dist/katex.min.css">
  <style>
    @page { size: A4; margin: 20mm; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #333; line-break: strict; }
    h1 { font-size: 20px; text-align: center; margin-bottom: 4px; }
    .meta { text-align: center; color: #666; font-size: 12px; margin-bottom: 24px; }
  </style>
</head>
<body>
  <h1>${paper.title}</h1>
  <div class="meta">总分：${paper.totalScore}分</div>
  <hr style="border: none; border-top: 1px solid #ddd; margin-bottom: 20px;">
  ${questionsHtml}
</body>
</html>`

  return generatePdfFromHtml(html, {
    format: 'A4',
    printBackground: true,
    margin: { top: '20mm', bottom: '20mm', left: '15mm', right: '15mm' },
  })
}

export async function closeBrowser(): Promise<void> {
  if (browserInstance) {
    await browserInstance.close()
    browserInstance = null
  }
}
