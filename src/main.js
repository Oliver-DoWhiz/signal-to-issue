import { analyzeFeedback, downloadTextFile, parseFeedbackInput, reportToMarkdown } from './analysis.js'
import { demoFeedbackText } from './demo-data.js'

const state = {
  inputText: demoFeedbackText,
  report: analyzeFeedback(parseFeedbackInput(demoFeedbackText)),
  selectedClusterId: null,
  activeFileName: 'demo-feedback.json',
  parseError: null,
}

const elements = {
  input: document.querySelector('#feedback-input'),
  fileName: document.querySelector('#active-file-name'),
  parseError: document.querySelector('#parse-error'),
  loadDemoButton: document.querySelector('#load-demo'),
  analyzeButton: document.querySelector('#analyze-feedback'),
  analyzeButtonBottom: document.querySelector('#analyze-feedback-bottom'),
  clearButton: document.querySelector('#clear-feedback'),
  importInput: document.querySelector('#file-input'),
  signalsScanned: document.querySelector('#metric-signals'),
  duplicatesCollapsed: document.querySelector('#metric-duplicates'),
  issuesDrafted: document.querySelector('#metric-issues'),
  releaseStatus: document.querySelector('#release-status'),
  insightSummary: document.querySelector('#insight-summary'),
  bulletSummary: document.querySelector('#bullet-summary'),
  clusterList: document.querySelector('#cluster-list'),
  issuePanel: document.querySelector('#issue-panel'),
  exportMarkdownButton: document.querySelector('#export-markdown'),
  exportJsonButton: document.querySelector('#export-json'),
  toast: document.querySelector('#notice-toast'),
}

function init() {
  elements.input.value = state.inputText
  bindEvents()
  ensureSelectedCluster()
  render()
}

function bindEvents() {
  elements.input.addEventListener('input', (event) => {
    state.inputText = event.target.value
  })

  elements.loadDemoButton.addEventListener('click', () => {
    state.inputText = demoFeedbackText
    state.activeFileName = 'demo-feedback.json'
    elements.input.value = demoFeedbackText
    runAnalysis()
  })

  elements.analyzeButton.addEventListener('click', () => {
    runAnalysis()
  })

  elements.analyzeButtonBottom.addEventListener('click', () => {
    runAnalysis()
  })

  elements.clearButton.addEventListener('click', () => {
    state.inputText = ''
    state.activeFileName = 'untitled.txt'
    state.parseError = null
    state.report = null
    state.selectedClusterId = null
    elements.input.value = ''
    render()
  })

  elements.importInput.addEventListener('change', async (event) => {
    const file = event.target.files?.[0]
    if (!file) {
      return
    }

    state.inputText = await file.text()
    state.activeFileName = file.name
    elements.input.value = state.inputText
    runAnalysis()
    event.target.value = ''
  })

  elements.exportMarkdownButton.addEventListener('click', () => {
    if (!state.report) {
      return
    }

    downloadTextFile('signal-to-issue-report.md', reportToMarkdown(state.report), 'text/markdown;charset=utf-8')
    showToast('Downloaded the issue bundle')
  })

  elements.exportJsonButton.addEventListener('click', () => {
    if (!state.report) {
      return
    }

    downloadTextFile(
      'signal-to-issue-report.json',
      `${JSON.stringify(state.report, null, 2)}\n`,
      'application/json;charset=utf-8',
    )
    showToast('Downloaded the raw report')
  })

  elements.clusterList.addEventListener('click', (event) => {
    const button = event.target.closest('[data-cluster-id]')
    if (!button) {
      return
    }

    state.selectedClusterId = button.dataset.clusterId
    renderIssuePanel()
    renderClusterList()
  })

  elements.issuePanel.addEventListener('click', async (event) => {
    const action = event.target.closest('[data-issue-action]')
    if (!action) {
      return
    }

    const cluster = getSelectedCluster()
    if (!cluster) {
      return
    }

    if (action.dataset.issueAction === 'copy') {
      await copyText(cluster.issueMarkdown)
      showToast(`Copied ${cluster.issueTitle}`)
      return
    }

    if (action.dataset.issueAction === 'download') {
      downloadTextFile(`${cluster.id}.md`, cluster.issueMarkdown, 'text/markdown;charset=utf-8')
      showToast(`Downloaded ${cluster.id}.md`)
    }
  })
}

function runAnalysis() {
  try {
    const items = parseFeedbackInput(state.inputText)
    if (!items.length) {
      state.parseError = 'No feedback entries detected. Paste JSON, CSV, or paragraph blocks first.'
      state.report = null
      state.selectedClusterId = null
      render()
      return
    }

    state.parseError = null
    state.report = analyzeFeedback(items)
    ensureSelectedCluster()
    render()
  } catch (error) {
    state.parseError = error instanceof Error ? error.message : 'Failed to parse feedback input.'
    state.report = null
    state.selectedClusterId = null
    render()
  }
}

function ensureSelectedCluster() {
  if (!state.report) {
    state.selectedClusterId = null
    return
  }

  const hasSelectedCluster = state.report.clusters.some((cluster) => cluster.id === state.selectedClusterId)
  if (!hasSelectedCluster) {
    state.selectedClusterId = state.report.clusters[0]?.id || null
  }
}

function render() {
  const report = state.report
  const scoreLabel = report
    ? report.clusters[0]?.score >= 18
      ? 'Strong release candidate'
      : 'Needs stronger signal density'
    : 'Awaiting analysis'

  elements.fileName.textContent = state.activeFileName
  elements.parseError.textContent = state.parseError || ''
  elements.parseError.hidden = !state.parseError
  elements.signalsScanned.textContent = String(report?.totalSignals || 0)
  elements.duplicatesCollapsed.textContent = String(report?.duplicateSignals || 0)
  elements.issuesDrafted.textContent = String(report?.clusters.length || 0)
  elements.releaseStatus.textContent = scoreLabel

  renderInsightSummary()
  renderClusterList()
  renderIssuePanel()
}

function renderInsightSummary() {
  const report = state.report
  if (!report) {
    elements.insightSummary.innerHTML = '<article><span>Top insight</span><strong>No report yet</strong></article>'
    elements.bulletSummary.innerHTML = '<p>Import a JSON, CSV, or plain text feedback dump and run analysis.</p>'
    return
  }

  elements.insightSummary.innerHTML = `
    <article>
      <span>Top insight</span>
      <strong>${escapeHtml(report.topInsight)}</strong>
    </article>
    <article>
      <span>Sources covered</span>
      <strong>${report.uniqueSources}</strong>
    </article>
    <article>
      <span>Generated at</span>
      <strong>${report.generatedAt}</strong>
    </article>
  `

  elements.bulletSummary.innerHTML = report.summaryPoints
    .map((point) => `<p>${escapeHtml(point)}</p>`)
    .join('')
}

function renderClusterList() {
  const report = state.report
  if (!report) {
    elements.clusterList.innerHTML = `
      <div class="empty-state">
        <h2>No report yet</h2>
        <p>Import a JSON, CSV, or plain text feedback dump and run analysis.</p>
      </div>
    `
    return
  }

  elements.clusterList.innerHTML = report.clusters
    .map((cluster) => {
      const selectedClass = cluster.id === state.selectedClusterId ? ' cluster-card-selected' : ''
      return `
        <button class="cluster-card${selectedClass}" type="button" data-cluster-id="${cluster.id}">
          <div class="cluster-topline">
            <span>${cluster.urgency} urgency</span>
            <strong>${cluster.score}</strong>
          </div>
          <h3>${escapeHtml(cluster.title)}</h3>
          <p>${escapeHtml(cluster.summary)}</p>
          <div class="cluster-meta">
            <span>${cluster.frequency} signals</span>
            <span>${escapeHtml(cluster.supportingSources.join(' · '))}</span>
          </div>
          <div class="label-row">
            ${cluster.labels.map((label) => `<span>${escapeHtml(label)}</span>`).join('')}
          </div>
        </button>
      `
    })
    .join('')
}

function renderIssuePanel() {
  const cluster = getSelectedCluster()
  if (!cluster) {
    elements.issuePanel.innerHTML = `
      <div class="empty-state">
        <h2>Choose a cluster</h2>
        <p>The issue draft and evidence chain will appear here.</p>
      </div>
    `
    return
  }

  elements.issuePanel.innerHTML = `
    <div class="panel-header">
      <div>
        <p class="panel-kicker">Issue draft</p>
        <h2>${escapeHtml(cluster.issueTitle)}</h2>
      </div>
      <div class="panel-actions">
        <button class="ghost-button" type="button" data-issue-action="copy">Copy issue</button>
        <button class="ghost-button" type="button" data-issue-action="download">Download</button>
      </div>
    </div>
    <section class="issue-layout">
      <article class="brief-card">
        <h3>Feature brief</h3>
        <pre>${escapeHtml(cluster.brief)}</pre>
      </article>
      <article class="evidence-card">
        <h3>Evidence chain</h3>
        <ul>
          ${cluster.evidence
            .map((item) => {
              return `
                <li>
                  <strong>${escapeHtml(item.source)} / ${escapeHtml(item.author)}</strong>
                  <span>${escapeHtml(item.quote)}</span>
                </li>
              `
            })
            .join('')}
        </ul>
      </article>
    </section>
    <article class="markdown-card">
      <h3>GitHub-ready markdown</h3>
      <pre>${escapeHtml(cluster.issueMarkdown)}</pre>
    </article>
  `
}

function getSelectedCluster() {
  return state.report?.clusters.find((cluster) => cluster.id === state.selectedClusterId) || null
}

async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
    return
  }

  const helper = document.createElement('textarea')
  helper.value = text
  document.body.append(helper)
  helper.select()
  document.execCommand('copy')
  helper.remove()
}

function showToast(message) {
  elements.toast.textContent = message
  elements.toast.hidden = false
  window.clearTimeout(showToast.timeoutId)
  showToast.timeoutId = window.setTimeout(() => {
    elements.toast.hidden = true
  }, 2200)
}

showToast.timeoutId = 0

function escapeHtml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

init()
