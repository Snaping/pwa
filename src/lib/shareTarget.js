// 解析 Web Share Target（GET）传入的分享数据，生成可预填的新笔记。
// 分享数据通过 manifest 的 share_target.params 映射到 URL query：title / text / url。
export function parseSharedNote(params) {
  const title = (params.get('title') || '').trim()
  const text = (params.get('text') || '').trim()
  const url = (params.get('url') || '').trim()

  if (!title && !text && !url) return null

  // Android 不支持 url 字段，链接常出现在 text 中；这里合并避免丢失。
  let content = text
  if (url && !content.includes(url)) {
    content = content ? `${content}\n\n${url}` : url
  }

  // 没有显式标题时，用正文首行作为标题。
  const noteTitle =
    title || (text ? text.split('\n')[0].slice(0, 60) : '分享的内容')

  return { title: noteTitle, content, tags: [] }
}
