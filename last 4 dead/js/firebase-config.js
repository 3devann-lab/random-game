// Paste your own config from the Firebase console here (see setup.md)
export const firebaseConfig = {
  apiKey: 'YOUR_API_KEY',
  authDomain: 'YOUR_PROJECT_ID.firebaseapp.com',
  databaseURL: 'https://YOUR_PROJECT_ID-default-rtdb.firebaseio.com',
  projectId: 'YOUR_PROJECT_ID',
  storageBucket: 'YOUR_PROJECT_ID.firebasestorage.app',
  messagingSenderId: 'YOUR_SENDER_ID',
  appId: 'YOUR_APP_ID',
};

export function firebaseReady() {
  const c = firebaseConfig;
  return !!(c.apiKey && !c.apiKey.startsWith('YOUR_') && c.databaseURL && !c.databaseURL.includes('YOUR_PROJECT_ID'));
}
