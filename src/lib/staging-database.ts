const stagingProject = 'aries-jmd-staging-20261202';
const stagingDatabase = 'https://' + stagingProject + '-default-rtdb.asia-southeast1.firebasedatabase.app';

export function checkStagingDatabase(project: string | undefined, url: string | undefined, credentialProject?: string) {
  if (project !== stagingProject) return;
  if (url !== stagingDatabase && url !== stagingDatabase + '/') {
    throw new Error('Staging requires its dedicated Firebase database URL.');
  }
  if (credentialProject !== undefined && credentialProject !== stagingProject) {
    throw new Error('Staging requires a matching Firebase service account.');
  }
}
