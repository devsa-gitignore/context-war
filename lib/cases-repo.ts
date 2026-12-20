'use client'

import { supabaseBrowser } from './supabase/client'
import type { CaseRequest, CaseTrace } from './types'

export type SavedCase = { id: string; case_id: string; question: string; documents: CaseRequest['documents']; last_trace: CaseTrace | null; created_at: string }

export function summarise(req: CaseRequest, trace: CaseTrace | null) {
  return { case_id: req.case_id, question: req.question, documents: req.documents, last_trace: trace }
}

export async function listCases(): Promise<SavedCase[]> {
  const { data, error } = await supabaseBrowser().from('cases').select('*').order('created_at', { ascending: false })
  if (error) throw new Error(error.message)
  return (data ?? []) as SavedCase[]
}

export async function saveCase(req: CaseRequest, trace: CaseTrace | null): Promise<void> {
  const { error } = await supabaseBrowser().from('cases').insert(summarise(req, trace))
  if (error) throw new Error(error.message)
}

export async function deleteCase(id: string): Promise<void> {
  const { error } = await supabaseBrowser().from('cases').delete().eq('id', id)
  if (error) throw new Error(error.message)
}

export async function getCase(id: string): Promise<SavedCase | null> {
  const { data, error } = await supabaseBrowser().from('cases').select('*').eq('id', id).maybeSingle()
  if (error) throw new Error(error.message)
  return data as SavedCase | null
}
