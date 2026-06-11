// 导出/导入：将全部数据序列化为 JSON 下载，或从文件读取以便合并。
const EXPORT_VERSION = 1

export function buildExport(notes, settings) {
  return {
    app: 'offline-notes',
    version: EXPORT_VERSION,
    exportedAt: Date.now(),
    settings,
    notes
  }
}

export function triggerDownload(data) {
  const text = JSON.stringify(data, null, 2)
  const blob = new Blob([text], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `notes-export-${new Date().toISOString().slice(0, 10)}.json`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export async function readImportFile(file) {
  const text = await file.text()
  let data
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('无法解析 JSON 文件')
  }
  if (!data || !Array.isArray(data.notes)) {
    throw new Error('文件格式无效：缺少 notes 数组')
  }
  return data
}
