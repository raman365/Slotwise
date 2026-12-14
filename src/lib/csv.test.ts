import { describe, expect, it } from 'vitest'
import { toCsv } from './csv'

describe('toCsv', () => {
  it('joins rows with CRLF and quotes only when needed', () => {
    const csv = toCsv(['Name', 'Notes', 'Count'], [
      ['Harry Ward', 'Plain', 2],
      ['Ava "Evie" Hughes', 'Line one\nline two', null],
      ['Comma, Person', ' padded', undefined],
    ])
    expect(csv).toBe(
      'Name,Notes,Count\r\n' +
        'Harry Ward,Plain,2\r\n' +
        '"Ava ""Evie"" Hughes","Line one\nline two",\r\n' +
        '"Comma, Person"," padded",',
    )
  })
})
