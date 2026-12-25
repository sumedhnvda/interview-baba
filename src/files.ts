export async function readResume(file: File) {
  if (file.size > 5 * 1024 * 1024) throw Error('Choose a file smaller than 5 MB.')
  let text = ''
  if (/\.pdf$/i.test(file.name)) {
    const pdf = await import('pdfjs-dist')
    pdf.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
    const loader = pdf.getDocument({ data: await file.arrayBuffer() })
    const doc = await loader.promise
    try {
      for (let i = 1; i <= Math.min(doc.numPages, 10); i++) {
        const page = await doc.getPage(i)
        const lines = await page.getTextContent()
        text +=
          lines.items
            .map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : ''))
            .join('') + '\n'
      }
    } finally {
      await loader.destroy()
    }
  } else if (/\.docx$/i.test(file.name)) {
    const mammoth = await import('mammoth')
    text = (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value
  } else if (/\.txt$/i.test(file.name)) text = await file.text()
  else throw Error('Choose a PDF, DOCX or TXT file.')
  if (!text.trim()) throw Error('No readable text found. Paste the resume text instead.')
  return text.trim()
}
