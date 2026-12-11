export const firebaseConfig = {
  apiKey: 'AIzaSyD0XBi7WkPfnOZAZIqfirBR2OWzmFxi5Vs',
  authDomain: 'last-evac.firebaseapp.com',
  databaseURL: 'https://last-evac-default-rtdb.firebaseio.com',
  projectId: 'last-evac',
  storageBucket: 'last-evac.firebasestorage.app',
  messagingSenderId: '313133936769',
  appId: '1:313133936769:web:6a72131f3f7e18f68a1d80',
};

export function firebaseReady() {
  const c = firebaseConfig;
  return !!(c.apiKey && !c.apiKey.startsWith('YOUR_') && c.databaseURL && !c.databaseURL.includes('YOUR_PROJECT_ID'));
}
