import test from 'node:test'
import assert from 'node:assert/strict'
import { analyzeFeedback, parseFeedbackInput } from './analysis.js'

test('parseFeedbackInput parses JSON arrays', () => {
  const items = parseFeedbackInput(
    JSON.stringify([
      {
        source: 'GitHub Issue',
        title: 'Need dedupe',
        body: 'Repeated requests should collapse together.',
      },
    ]),
  )

  assert.equal(items.length, 1)
  assert.equal(items[0].title, 'Need dedupe')
})

test('parseFeedbackInput parses CSV payloads', () => {
  const items = parseFeedbackInput(
    'source,title,body,author\nGitHub Issue,Need digest,Ship a Friday digest,Maya',
  )

  assert.equal(items.length, 1)
  assert.equal(items[0].source, 'GitHub Issue')
  assert.equal(items[0].author, 'Maya')
})

test('analyzeFeedback builds ranked clusters and counts duplicates', () => {
  const items = parseFeedbackInput(
    JSON.stringify([
      {
        id: '1',
        source: 'GitHub Issue',
        title: 'Need grouped duplicates',
        body: 'Please group duplicate requests in one place.',
        role: 'maintainer',
        votes: 20,
      },
      {
        id: '2',
        source: 'GitHub Discussion',
        title: 'Need grouped duplicates',
        body: 'Please group duplicate requests in one place.',
        role: 'founder',
        votes: 12,
      },
      {
        id: '3',
        source: 'Support',
        title: 'Need evidence chain',
        body: 'Keep quotes attached to every generated ticket.',
        role: 'pm',
        votes: 8,
      },
    ]),
  )

  const report = analyzeFeedback(items)

  assert.equal(report.duplicateSignals, 1)
  assert.match(report.clusters[0].title, /Merge recurring requests/)
  assert.ok(report.clusters.length > 1)
})
