const test = require('node:test');
const assert = require('node:assert/strict');
const { manpowerDocumentProgress, displayDocumentStatus, documentStatusOptions } = require('../src/components/manpower/document-progress.ts');
const base = ['Aadhar Card', 'CV', 'Personal Details', 'Form A', 'Induction', 'Signed Contract', 'Medical Report'];
const docs = (names, status) => names.map(name => ({name, status}));
const progress = (documents, trade = 'Others') => manpowerDocumentProgress({trade, documents});

test('one received option and backward compatibility', () => {
  assert.deepEqual(documentStatusOptions, ['Pending','Submitted','Received','Not Applicable']);
  assert.equal(displayDocumentStatus('Collected'), 'Received');
  assert.equal(progress(docs(base,'Collected')).percent, 100);
});
test('excluded documents do not contribute to either count', () => {
  const result = progress([...docs(base.slice(0,5),'Received'), ...docs(['Pan Card','Medical Report','First Aid Certificate','Skill Certificate','IRATA Certificate'],'Not Applicable')], 'RA Level 3');
  assert.equal(result.total, 6);
  assert.deepEqual(result.pending, ['Signed Contract']);
  assert.equal(Math.round(result.percent), 83);
});
test('extra applicable rows count and submitted remains complete', () => {
  const result = progress([...docs(base,'Submitted'), ...docs(['Skill Certificate'],'Pending')]);
  assert.equal(result.percent, 87.5);
});
test('all excluded displays N/A and missing requirements stay pending', () => {
  assert.equal(progress(docs(base,'Not Applicable')).percent, null);
  assert.equal(progress([], 'RA Level 3').pending.length, 9);
});
