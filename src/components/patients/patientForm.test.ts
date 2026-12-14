import { describe, expect, it } from 'vitest'
import { validatePatientForm } from './patientForm'
import { formatUkDate, parseUkDate } from '../../lib/dates'

const base = {
  firstName: 'Ada',
  lastName: 'Lovelace',
  dateOfBirth: '10/12/1985',
  phone: '07700 900123',
  email: 'ada@example.com',
  address: '',
  medicalNotes: '',
}
const today = new Date(2026, 11, 14)

describe('parseUkDate', () => {
  it('reads day first and rejects impossible dates', () => {
    expect(parseUkDate('14/03/1988')).toBe('1988-03-14')
    expect(parseUkDate('1.2.2001')).toBe('2001-02-01')
    expect(parseUkDate('31/02/2001')).toBeNull()
    expect(parseUkDate('2001-02-01')).toBeNull()
    expect(formatUkDate('1988-03-14')).toBe('14/03/1988')
  })
})

describe('validatePatientForm', () => {
  it('accepts a valid form and converts the date', () => {
    const r = validatePatientForm(base, today)
    expect(r.ok && r.data.dateOfBirth).toBe('1985-12-10')
  })
  it('allows a blank email but not a malformed one', () => {
    expect(validatePatientForm({ ...base, email: '' }, today).ok).toBe(true)
    const r = validatePatientForm({ ...base, email: 'nope' }, today)
    expect(!r.ok && r.errors.email).toMatch(/valid email/)
  })
  it('explains each problem on its own field', () => {
    const r = validatePatientForm({ ...base, firstName: ' ', dateOfBirth: '01/01/2030', phone: '123' }, today)
    expect(r.ok).toBe(false)
    if (r.ok) return
    expect(r.errors.firstName).toBe('Enter a first name')
    expect(r.errors.dateOfBirth).toBe('Date of birth cannot be in the future')
    expect(r.errors.phone).toMatch(/10 digits/)
  })
})
