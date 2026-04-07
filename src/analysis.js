const themeCatalog = [
  {
    id: 'dedupe-demand',
    title: 'Merge recurring requests into one demand map',
    summary:
      'Teams want one view that collapses duplicate asks from issues, discussions, and community channels.',
    opportunity:
      'Give maintainers a single demand map so roadmap decisions start from repeated evidence instead of scattered anecdotes.',
    labels: ['triage', 'dedupe', 'feedback-intelligence'],
    keywords: ['dedupe', 'duplicate', 'group', 'merge', 'recurring', 'triage', 'signal', 'roadmap'],
  },
  {
    id: 'evidence-chain',
    title: 'Preserve evidence when turning feedback into specs',
    summary:
      'Users want each brief and issue to retain the original quotes, context, and source links that justify the work.',
    opportunity:
      'Make every request explainable by attaching the right quotes and conversation trails directly to the generated issue.',
    labels: ['evidence', 'brief', 'issue-generation'],
    keywords: ['evidence', 'quote', 'proof', 'brief', 'spec', 'context', 'roadmap', 'ticket'],
  },
  {
    id: 'connector-intake',
    title: 'Pull feedback from the channels teams actually use',
    summary:
      'Connector demand is high because copying data manually from Slack, Discord, and support tools burns time.',
    opportunity:
      'Expand the wedge from GitHub into Slack, Discord, support inboxes, and transcripts while keeping the workflow self-hostable.',
    labels: ['connectors', 'slack', 'discord'],
    keywords: ['connector', 'connectors', 'slack', 'discord', 'support', 'import', 'integration'],
  },
  {
    id: 'priority-scoring',
    title: 'Rank requests with a signal score, not intuition',
    summary:
      'Teams need prioritization that combines request frequency with user type and urgency.',
    opportunity:
      'Replace hand-wavy planning meetings with a score that reflects who asked, how often they asked, and how painful the problem is.',
    labels: ['priority', 'scoring', 'planning'],
    keywords: ['priority', 'score', 'impact', 'rank', 'urgent', 'frequency', 'customer', 'maintainer'],
  },
  {
    id: 'digest-reporting',
    title: 'Publish a weekly digest that maintainers can share',
    summary:
      'Maintainers want a weekly summary they can post to communities or planning docs without rewriting everything.',
    opportunity:
      'Turn the analysis engine into a weekly product digest that closes the loop with users and internal teams.',
    labels: ['digest', 'reporting', 'weekly-update'],
    keywords: ['digest', 'weekly', 'summary', 'report', 'friday', 'planning', 'shareable'],
  },
]

const stopWords = new Set([
  'a',
  'about',
  'after',
  'all',
  'an',
  'and',
  'are',
  'as',
  'at',
  'be',
  'before',
  'but',
  'by',
  'for',
  'from',
  'how',
  'i',
  'if',
  'in',
  'into',
  'is',
  'it',
  'just',
  'need',
  'of',
  'on',
  'or',
  'our',
  'so',
  'that',
  'the',
  'their',
  'them',
  'there',
  'this',
  'to',
  'up',
  'want',
  'we',
  'with',
  'would',
])

const roleWeights = {
  maintainer: 3,
  founder: 3,
  pm: 2,
  support: 2,
  ops: 2,
  community: 1,
}

export function parseFeedbackInput(rawText) {
  const trimmed = rawText.trim()
  if (!trimmed) {
    return []
  }

  const jsonItems = parseJsonInput(trimmed)
  if (jsonItems) {
    return jsonItems
  }

  const csvItems = parseCsvInput(trimmed)
  if (csvItems.length > 1 || (csvItems.length === 1 && looksLikeCsv(trimmed))) {
    return csvItems
  }

  return parseParagraphInput(trimmed)
}

export function analyzeFeedback(items) {
  const duplicatesCollapsed = findDuplicates(items)
  const groups = new Map()

  duplicatesCollapsed.uniqueItems.forEach((item) => {
    const themeId = scoreTheme(item)
    const bucket = groups.get(themeId) || []
    bucket.push(item)
    groups.set(themeId, bucket)
  })

  const clusters = Array.from(groups.entries())
    .map(([themeId, group]) => buildCluster(themeId, group))
    .sort((left, right) => right.score - left.score)

  const totalSignals = items.length
  const uniqueSources = new Set(items.map((item) => item.source)).size
  const topCluster = clusters[0]

  return {
    totalSignals,
    uniqueSources,
    duplicateSignals: duplicatesCollapsed.duplicateCount,
    topInsight: topCluster
      ? `${topCluster.title} is the strongest wedge right now.`
      : 'No major feedback themes detected.',
    summaryPoints: clusters.slice(0, 3).map((cluster, index) => {
      return `${index + 1}. ${cluster.title} scored ${cluster.score} from ${cluster.frequency} supporting signals.`
    }),
    clusters,
    generatedAt: new Date().toISOString().slice(0, 10),
  }
}

export function reportToMarkdown(report) {
  const sections = [
    '# Signal-to-Issue report',
    '',
    `Generated at: ${report.generatedAt}`,
    `Signals scanned: ${report.totalSignals}`,
    `Duplicate signals collapsed: ${report.duplicateSignals}`,
    '',
    '## Summary',
    ...report.summaryPoints.map((point) => `- ${point}`),
    '',
    ...report.clusters.flatMap((cluster) => [cluster.issueMarkdown, '', '---', '']),
  ]

  return `${sections.join('\n').trim()}\n`
}

export function downloadTextFile(fileName, content, mimeType) {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  anchor.click()
  URL.revokeObjectURL(url)
}

function parseJsonInput(rawText) {
  try {
    const parsed = JSON.parse(rawText)
    const records = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray(parsed.items)
        ? parsed.items
        : null

    if (!records) {
      return null
    }

    return records.map((record, index) => normalizeRecord(record, `json-${index + 1}`))
  } catch {
    return null
  }
}

function parseCsvInput(rawText) {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)

  if (lines.length < 2) {
    return []
  }

  const headers = splitCsvLine(lines[0]).map((header) => header.toLowerCase())
  if (!headers.includes('title') || !headers.includes('body')) {
    return []
  }

  return lines.slice(1).map((line, index) => {
    const cells = splitCsvLine(line)
    const record = Object.fromEntries(headers.map((header, headerIndex) => [header, cells[headerIndex] || '']))
    return normalizeRecord(record, `csv-${index + 1}`)
  })
}

function parseParagraphInput(rawText) {
  return rawText
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block, index) => {
      const lines = block
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
      const [firstLine, ...rest] = lines
      const body = rest.join(' ') || firstLine
      return {
        id: `note-${index + 1}`,
        source: 'Note',
        title: firstLine.slice(0, 96),
        body,
        author: 'Unknown',
        role: 'community',
        createdAt: new Date().toISOString().slice(0, 10),
        votes: 1,
        tags: [],
      }
    })
}

function normalizeRecord(record, fallbackId) {
  const data = record && typeof record === 'object' ? record : {}
  const title = toText(data.title || data.subject || data.summary || 'Untitled feedback')
  const body = toText(data.body || data.content || data.description || title)
  const tagsValue = data.tags || data.labels || []

  return {
    id: toText(data.id || data.slug || fallbackId),
    source: toText(data.source || data.channel || 'Imported'),
    title,
    body,
    author: toText(data.author || data.user || 'Unknown'),
    role: toText(data.role || data.user_type || 'community').toLowerCase(),
    createdAt: toText(data.createdAt || data.created_at || data.date || new Date().toISOString().slice(0, 10)),
    votes: Number(data.votes || data.upvotes || data.priority || 1),
    tags: Array.isArray(tagsValue)
      ? tagsValue.map((tag) => toText(tag)).filter(Boolean)
      : toText(tagsValue)
          .split(/[|,]/)
          .map((tag) => tag.trim())
          .filter(Boolean),
    link: data.link ? toText(data.link) : undefined,
  }
}

function buildCluster(themeId, items) {
  const theme = themeCatalog.find((entry) => entry.id === themeId) || themeCatalog[0]
  const evidence = items
    .slice()
    .sort((left, right) => right.votes - left.votes)
    .slice(0, 3)
    .map((item) => ({
      id: item.id,
      source: item.source,
      author: item.author,
      role: item.role,
      quote: quoteSnippet(item.body),
      votes: item.votes,
      link: item.link,
    }))

  const frequency = items.length
  const votes = items.reduce((total, item) => total + item.votes, 0)
  const weightedRoles = items.reduce((total, item) => total + (roleWeights[item.role] || 1), 0)
  const score = frequency * 3 + Math.round(votes / 6) + weightedRoles
  const urgency = score >= 18 ? 'High' : score >= 12 ? 'Medium' : 'Low'
  const supportingSources = Array.from(new Set(items.map((item) => item.source)))

  const brief = [
    `Problem: ${theme.summary}`,
    `Observed demand: ${frequency} distinct signals across ${supportingSources.join(', ')}.`,
    `Why now: ${theme.opportunity}`,
    'Suggested scope: Start with the smallest workflow that proves the theme in an open-source maintainer loop.',
  ].join('\n')

  const issueMarkdown = [
    `## ${theme.title}`,
    '',
    `**Theme**: ${theme.id}`,
    `**Signal score**: ${score}`,
    `**Urgency**: ${urgency}`,
    `**Labels**: ${theme.labels.map((label) => `\`${label}\``).join(', ')}`,
    '',
    '### Summary',
    theme.summary,
    '',
    '### Opportunity',
    theme.opportunity,
    '',
    '### Evidence',
    ...evidence.map((item) => {
      const sourceLink = item.link ? ` (${item.link})` : ''
      return `- ${item.source} / ${item.author} [${item.role}]${sourceLink}: "${item.quote}"`
    }),
    '',
    '### Proposed scope',
    '- Add a dedicated workflow for this theme in the self-serve app.',
    '- Preserve evidence links so maintainers can audit where the request came from.',
    '- Make the final output exportable as a GitHub-ready issue body.',
    '',
    '### Acceptance criteria',
    '- The theme appears as a ranked cluster in the dashboard.',
    '- Every generated issue includes at least 3 supporting evidence snippets when available.',
    '- Users can copy or download the issue body without manual cleanup.',
    '',
  ].join('\n')

  return {
    id: theme.id,
    theme: theme.id,
    title: theme.title,
    summary: theme.summary,
    opportunity: theme.opportunity,
    labels: theme.labels,
    score,
    frequency,
    urgency,
    supportingSources,
    evidence,
    brief,
    issueTitle: theme.title,
    issueMarkdown,
  }
}

function findDuplicates(items) {
  const seen = new Map()
  const uniqueItems = []
  let duplicateCount = 0

  items.forEach((item) => {
    const signature = normalize(`${item.title} ${item.body}`)
    const existing = seen.get(signature)

    if (existing) {
      duplicateCount += 1
      existing.votes += item.votes
      existing.tags = Array.from(new Set([...existing.tags, ...item.tags]))
      return
    }

    const clone = { ...item, tags: [...item.tags] }
    seen.set(signature, clone)
    uniqueItems.push(clone)
  })

  return { uniqueItems, duplicateCount }
}

function scoreTheme(item) {
  const tokens = tokenize(`${item.title} ${item.body} ${item.tags.join(' ')}`)
  let bestTheme = themeCatalog[0]
  let bestScore = -1

  themeCatalog.forEach((theme) => {
    const score = theme.keywords.reduce((total, keyword) => {
      return total + (tokens.includes(keyword) ? 2 : 0)
    }, 0)

    if (score > bestScore) {
      bestScore = score
      bestTheme = theme
    }
  })

  return bestTheme.id
}

function tokenize(text) {
  return normalize(text)
    .split(/\s+/)
    .filter((token) => token && !stopWords.has(token))
}

function normalize(text) {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ')
}

function toText(value) {
  if (typeof value === 'string') {
    return value.trim()
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value)
  }
  return ''
}

function quoteSnippet(text) {
  const compact = text.replace(/\s+/g, ' ').trim()
  return compact.length > 140 ? `${compact.slice(0, 137)}...` : compact
}

function splitCsvLine(line) {
  const cells = []
  let current = ''
  let insideQuotes = false

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index]

    if (char === '"') {
      const nextChar = line[index + 1]
      if (insideQuotes && nextChar === '"') {
        current += '"'
        index += 1
      } else {
        insideQuotes = !insideQuotes
      }
      continue
    }

    if (char === ',' && !insideQuotes) {
      cells.push(current.trim())
      current = ''
      continue
    }

    current += char
  }

  cells.push(current.trim())
  return cells
}

function looksLikeCsv(rawText) {
  return rawText.includes(',') && rawText.split(/\r?\n/).length >= 2
}
