// Login + cloud sync for Budget Bot (Firebase Authentication + Cloud Firestore, free Spark plan).
const V = '13.2.0';
const $ = s => document.querySelector(s);
const cfg = window.FIREBASE_CONFIG;

function msg(text, kind) { const m = $('#acctMsg'); m.textContent = text || ''; m.className = 'note ' + (kind || ''); }
function setState(t) { $('#syncState').textContent = t; }
const busy = on => ['#lIn', '#lUp', '#lGoogle'].forEach(id => { $(id).disabled = on; });

const ERRORS = {
  'auth/invalid-credential': 'Wrong email or password.',
  'auth/wrong-password': 'Wrong email or password.',
  'auth/user-not-found': 'No account with that email. Tap "Create account".',
  'auth/email-already-in-use': 'That email already has an account. Tap "Sign in".',
  'auth/weak-password': 'Use a password with at least 6 characters.',
  'auth/invalid-email': 'That email address doesn’t look right.',
  'auth/popup-closed-by-user': 'Google sign-in was closed.',
  'auth/popup-blocked': 'Your browser blocked the Google window. Try again, or use email.',
  'auth/unauthorized-domain': 'This website isn’t allowed yet. Add it under Firebase → Authentication → Settings → Authorized domains.',
  'auth/network-request-failed': 'No internet connection.',
  'auth/too-many-requests': 'Too many tries. Wait a few minutes.',
};
const explain = e => ERRORS[e && e.code] || 'Something went wrong' + (e && e.code ? ` (${e.code})` : '') + '.';

function ready() {
  return new Promise(res => { if (window.BudgetApp) res(window.BudgetApp); else window.addEventListener('budgetapp-ready', () => res(window.BudgetApp), {once: true}); });
}

const App = await ready();

if (!cfg) {
  setState('off');
  $('#acctNote').textContent = 'Login isn’t set up yet. Follow "Turn on login & sync" in the README to add it. Until then, your data stays on this phone.';
  $('#loginForm').hidden = true; $('#lGoogle').hidden = true; $('#lForgot').hidden = true;
} else {
  let fb;
  try {
    const [appMod, authMod, fsMod] = await Promise.all([
      import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`),
      import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`),
      import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`),
    ]);
    fb = {...appMod, ...authMod, ...fsMod};
  } catch (e) {
    setState('offline');
    msg('Can’t reach the sync service (no internet?). Your data is still saved on this phone.', 'err');
  }
  if (fb) start(fb);
}

function start(fb) {
  const app = fb.initializeApp(cfg);
  const auth = fb.getAuth(app);
  const db = fb.getFirestore(app);
  let ref = null, unsub = null, timer = null, writing = false, again = false;

  const pack = d => JSON.parse(JSON.stringify({...d, chat: (d.chat || []).slice(-100), updatedAt: d.updatedAt || Date.now()}));

  function merge(local, remote) {
    if (!local.txns.length) return remote;
    if (!remote.txns || !remote.txns.length) return local;
    const byId = new Map();
    for (const x of remote.txns) byId.set(x.id, x);
    for (const x of local.txns) byId.set(x.id, x);
    const newer = (local.updatedAt || 0) >= (remote.updatedAt || 0) ? local : remote;
    return {...newer, txns: [...byId.values()], learned: {...(remote.learned || {}), ...(local.learned || {})}, updatedAt: Date.now()};
  }

  async function push() {
    if (!ref) return;
    if (writing) { again = true; return; }
    writing = true; setState('syncing…');
    try { await fb.setDoc(ref, pack(App.getData())); setState('synced ✓'); stamp(); }
    catch (e) { setState('not synced'); msg('Couldn’t sync: ' + explain(e), 'err'); }
    writing = false;
    if (again) { again = false; push(); }
  }
  const stamp = () => { $('#acctSynced').textContent = 'Synced ' + new Date().toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'}); };

  App.onChange(() => { if (!ref) return; clearTimeout(timer); setState('saving…'); timer = setTimeout(push, 1200); });

  fb.onAuthStateChanged(auth, async user => {
    if (unsub) { unsub(); unsub = null; }
    ref = null;
    if (!user) {
      $('#acctOut').hidden = false; $('#acctIn').hidden = true; setState('signed out');
      return;
    }
    $('#acctOut').hidden = true; $('#acctIn').hidden = false;
    $('#acctWho').textContent = user.email || user.displayName || 'Signed in';
    setState('syncing…'); msg('');
    const r = fb.doc(db, 'users', user.uid);
    try {
      const snap = await fb.getDoc(r);
      const local = App.getData();
      const merged = snap.exists() ? merge(local, snap.data()) : local;
      App.setData(merged);
      ref = r;
      await push();
      unsub = fb.onSnapshot(r, s => {
        if (s.metadata.hasPendingWrites || !s.exists()) return;
        const remote = s.data();
        if ((remote.updatedAt || 0) > (App.getData().updatedAt || 0)) { App.setData(remote); setState('synced ✓'); stamp(); }
      }, () => setState('not synced'));
    } catch (e) {
      setState('not synced');
      $('#acctSynced').textContent = '';
      msg('Signed in, but couldn’t load your data: ' + explain(e) + ' Check the Firestore rules in the README.', 'err');
    }
  });

  $('#loginForm').addEventListener('submit', async e => {
    e.preventDefault(); busy(true); msg('Signing in…');
    try { await fb.signInWithEmailAndPassword(auth, $('#lEmail').value.trim(), $('#lPass').value); msg(''); }
    catch (err) { msg(explain(err), 'err'); }
    busy(false);
  });
  $('#lUp').addEventListener('click', async () => {
    if (!$('#loginForm').reportValidity()) return;
    busy(true); msg('Creating your account…');
    try { await fb.createUserWithEmailAndPassword(auth, $('#lEmail').value.trim(), $('#lPass').value); msg(''); }
    catch (err) { msg(explain(err), 'err'); }
    busy(false);
  });
  $('#lGoogle').addEventListener('click', async () => {
    busy(true); msg('');
    try { await fb.signInWithPopup(auth, new fb.GoogleAuthProvider()); }
    catch (err) { msg(explain(err), 'err'); }
    busy(false);
  });
  $('#lForgot').addEventListener('click', async () => {
    const email = $('#lEmail').value.trim();
    if (!email) { msg('Type your email above first, then tap "Forgot password?".', 'err'); $('#lEmail').focus(); return; }
    try { await fb.sendPasswordResetEmail(auth, email); msg('Check your email for a reset link.', 'ok'); }
    catch (err) { msg(explain(err), 'err'); }
  });
  let armed = false;
  $('#lOut').addEventListener('click', async e => {
    if (!armed) { armed = true; e.target.textContent = 'Tap again — removes data from this phone (it stays in your account)'; setTimeout(() => { armed = false; e.target.textContent = 'Sign out of this phone'; }, 5000); return; }
    armed = false; e.target.textContent = 'Sign out of this phone';
    clearTimeout(timer); if (ref) await push();
    ref = null; await fb.signOut(auth);
    App.wipeLocal();
    msg('Signed out. Your data is safe in your account.', 'ok');
  });
}
