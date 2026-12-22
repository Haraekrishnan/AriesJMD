import type { DocumentStatus, ManpowerProfile } from '@/lib/types';

export const documentStatusOptions = ['Pending', 'Submitted', 'Received', 'Not Applicable'] as const;

export function displayDocumentStatus(status: DocumentStatus) {
  return status === 'Collected' ? 'Received' : status;
}

export function manpowerDocumentProgress(profile: Pick<ManpowerProfile, 'trade' | 'documents'>) {
  const names = new Set(['Aadhar Card', 'CV', 'Personal Details', 'Form A', 'Induction', 'Signed Contract', 'Medical Report']);
  const needsIrata = ['RA Level 1', 'RA Level 2', 'RA Level 3', 'RA + Supervisor'].includes(profile.trade);
  if (needsIrata) names.add('IRATA Certificate');
  if (profile.trade === 'RA Level 3') names.add('First Aid Certificate');

  // Include the extra rows retained by the profile form, once per document.
  const statuses = new Map<string, DocumentStatus>();
  for (const doc of profile.documents || []) {
    if (!doc.name || (doc.name === 'IRATA Certificate' && !needsIrata)) continue;
    names.add(doc.name);
    statuses.set(doc.name, displayDocumentStatus(doc.status));
  }
  const collected: string[] = [], pending: string[] = [];
  for (const name of names) {
    const status = statuses.get(name);
    if (status === 'Not Applicable') continue;
    (status === 'Received' || status === 'Submitted' ? collected : pending).push(name);
  }
  const total = collected.length + pending.length;
  return { collected, pending, total, percent: total ? collected.length / total * 100 : null };
}
