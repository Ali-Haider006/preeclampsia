import { supabase } from './supabase'
import type { Level, VisitInput } from '../engine/guidelines'
import type { Outcome } from '../samples'

export interface CaseRow {
  id: string
  study_id: string
  input: VisitInput
  result: Level
  secs: number | null
  aspirin: boolean
  outcome: Outcome
}
export type NewCase = Omit<CaseRow, 'id'>

const COLUMNS = 'id, study_id, input, result, secs, aspirin, outcome'

const db = () => {
  if (!supabase) throw new Error('Saving is not set up on this site.')
  return supabase
}

export const errText = (e: unknown): string => (e instanceof Error ? e.message : 'Something went wrong.')

export async function fetchCases(): Promise<CaseRow[]> {
  const { data, error } = await db().from('test_cases').select(COLUMNS).order('created_at')
  if (error) throw new Error(error.message)
  return (data ?? []) as CaseRow[]
}

export async function upsertCase(row: NewCase): Promise<CaseRow> {
  const { data, error } = await db().from('test_cases').upsert(row, { onConflict: 'owner,study_id' }).select(COLUMNS).single()
  if (error) throw new Error(error.message)
  return data as CaseRow
}

export async function patchCase(id: string, patch: Partial<Pick<CaseRow, 'aspirin' | 'outcome'>>): Promise<void> {
  const { error } = await db().from('test_cases').update(patch).eq('id', id)
  if (error) throw new Error(error.message)
}

export async function sendFeedback(body: string): Promise<void> {
  const { error } = await db().from('feedback').insert({ body })
  if (error) throw new Error(error.message)
}
