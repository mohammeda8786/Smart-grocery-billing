import { useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';

const rawApiUrl = import.meta.env.VITE_API_URL?.trim();
const normalizedApiUrl = rawApiUrl
  ? rawApiUrl.replace(/\/$/, '').replace(/\/api$/, '')
  : null;
const api = axios.create({
  baseURL: normalizedApiUrl ? `${normalizedApiUrl}/api` : '/api',
  timeout: 8000,
});

const authTokenKey = 'groceryBillingToken';
const logoSrc = `${import.meta.env.BASE_URL}grocery-billing-logo.png`;

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(authTokenKey);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

const initialProductState = {
  name: '',
  ratePerKg: 0,
  ratePerPadi: 0,
};

function formatCurrency(value) {
  return `₹${value.toFixed(2)}`;
}

function clampNumber(value, minimum = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= minimum ? parsed : minimum;
}

function getTamilUnit(unit) {
  if (unit === 'KG') return 'கிலோ';
  if (unit === 'PADI') return 'படி';
  return unit;
}

function AuthPage({ onAuthenticated, initialError = '' }) {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(initialError);
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const isRegistering = mode === 'register';

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await api.post(`/auth/${mode}`, {
        ...(isRegistering ? { name: name.trim() } : {}),
        email: email.trim(),
        password,
      });
      if (isRegistering) {
        setMode('login');
        setPassword('');
        setSuccess('Account created successfully. Sign in with your email and password.');
      } else {
        onAuthenticated(response.data);
      }
    } catch (err) {
      console.error(err);
      const apiMessage = err?.response?.data?.message;
      if (apiMessage) {
        setError(apiMessage);
      } else if (!err.response || err.response.status === 404) {
        setError('Cannot reach the authentication API. Deploy the backend and set VITE_API_URL to its URL ending in /api.');
      } else {
        setError('Unable to authenticate. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const changeMode = () => {
    setMode(isRegistering ? 'login' : 'register');
    setError('');
    setSuccess('');
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-soft sm:p-8">
        <img src={logoSrc} alt="Grocery Billing" className="mx-auto mb-4 h-36 w-36 object-contain" />
        <p className="text-xs uppercase tracking-[0.3em] text-sky-600">Weekly Market Billing</p>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900">
          {isRegistering ? 'Create your account' : 'Welcome back'}
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          {isRegistering ? 'Register to start managing your grocery bills.' : 'Sign in to continue to your billing dashboard.'}
        </p>

        {error && (
          <div role="alert" className="mt-5 rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}
        {success && (
          <div role="status" className="mt-5 rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            {success}
          </div>
        )}

        <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
          {isRegistering && (
            <label className="block text-sm font-medium text-slate-700">
              Name
              <input
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                autoComplete="name"
                maxLength={80}
                required
                className="mt-2 w-full rounded-2xl border border-slate-300 bg-slate-50 px-4 py-3 outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-200"
              />
            </label>
          )}
          <label className="block text-sm font-medium text-slate-700">
            Email
            <input
              type="email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                setSuccess('');
              }}
              autoComplete="email"
              required
              className="mt-2 w-full rounded-2xl border border-slate-300 bg-slate-50 px-4 py-3 outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-200"
            />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Password
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete={isRegistering ? 'new-password' : 'current-password'}
              minLength={8}
              required
              className="mt-2 w-full rounded-2xl border border-slate-300 bg-slate-50 px-4 py-3 outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-200"
            />
            {isRegistering && <span className="mt-1 block text-xs text-slate-500">Use at least 8 characters.</span>}
          </label>
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-2xl bg-sky-600 px-4 py-3 font-semibold text-white transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? 'Please wait…' : isRegistering ? 'Create account' : 'Sign in'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          {isRegistering ? 'Already have an account?' : 'New to the billing app?'}{' '}
          <button type="button" onClick={changeMode} className="font-semibold text-sky-700 hover:text-sky-800">
            {isRegistering ? 'Sign in' : 'Register'}
          </button>
        </p>
      </section>
    </main>
  );
}

function StockManagement() {
  const [products, setProducts] = useState([]);
  const [movements, setMovements] = useState([]);
  const [productId, setProductId] = useState('');
  const [type, setType] = useState('received');
  const [quantityKg, setQuantityKg] = useState('1');
  const [reason, setReason] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');

  const loadStock = async () => {
    setLoading(true);
    setError('');
    try {
      const [stockResponse, movementResponse] = await Promise.all([
        api.get('/stock'),
        api.get('/stock/movements'),
      ]);
      setProducts(stockResponse.data);
      setMovements(movementResponse.data);
      if (
        stockResponse.data.length > 0
        && !stockResponse.data.some((product) => product._id === productId)
      ) {
        setProductId(stockResponse.data[0]._id);
      }
    } catch (requestError) {
      console.error(requestError);
      setError(requestError?.response?.data?.message || 'Unable to load stock management.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStock();
  }, []);

  const initializeStock = async () => {
    if (!window.confirm('Initialize 100 kg only for products that do not yet have a stock record? Existing stock will not be changed.')) {
      return;
    }
    setSaving(true);
    setError('');
    setStatus('');
    try {
      const response = await api.post('/stock/initialize');
      setStatus(response.data.message);
      await loadStock();
    } catch (requestError) {
      console.error(requestError);
      setError(requestError?.response?.data?.message || 'Unable to initialize stock.');
    } finally {
      setSaving(false);
    }
  };

  const submitAdjustment = async (event) => {
    event.preventDefault();
    if (
      type !== 'received'
      && !window.confirm(type === 'removed'
        ? `Record removal of ${quantityKg} kg?`
        : `Set the actual balance to ${quantityKg} kg?`)
    ) {
      return;
    }
    setSaving(true);
    setError('');
    setStatus('');
    try {
      const response = await api.post('/stock/adjust', {
        productId,
        type,
        quantityKg: Number(quantityKg),
        reason: reason.trim(),
      });
      setStatus(`${response.data.message}: ${response.data.productName} now has ${response.data.quantityKg} kg.`);
      setReason('');
      await loadStock();
    } catch (requestError) {
      console.error(requestError);
      setError(requestError?.response?.data?.message || 'Unable to update stock.');
    } finally {
      setSaving(false);
    }
  };

  const filteredProducts = products.filter((product) => {
    const query = search.trim().toLowerCase();
    return !query
      || product.name.toLowerCase().includes(query)
      || (product.tamilName || '').toLowerCase().includes(query);
  });

  return (
    <section className="mt-6 space-y-5">
      <div className="flex flex-col gap-3 rounded-3xl bg-white p-5 shadow-soft sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold">Stock Management</h2>
          <p className="mt-1 text-sm text-slate-500">Track quantities in kg. PADI billing deducts 0.75 kg per PADI.</p>
        </div>
        <button
          type="button"
          onClick={initializeStock}
          disabled={saving || loading}
          className="rounded-2xl bg-sky-600 px-4 py-3 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
        >
          Initialize missing stock (100 kg)
        </button>
      </div>

      {error && <p role="alert" className="rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
      {status && <p role="status" className="rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{status}</p>}

      <div className="grid gap-5 lg:grid-cols-[0.8fr_1.2fr]">
        <form onSubmit={submitAdjustment} className="space-y-4 rounded-3xl bg-white p-5 shadow-soft">
          <div>
            <h3 className="text-lg font-semibold">Record stock movement</h3>
            <p className="mt-1 text-sm text-slate-500">Every manual change is saved with its reason.</p>
          </div>
          <label className="block text-sm font-medium text-slate-700">
            Product
            <select
              value={productId}
              onChange={(event) => setProductId(event.target.value)}
              required
              className="mt-2 w-full rounded-2xl border border-slate-300 bg-slate-50 px-4 py-3"
            >
              <option value="" disabled>Select a product</option>
              {products.map((product) => (
                <option key={product._id} value={product._id}>{product.name}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Action
            <select
              value={type}
              onChange={(event) => setType(event.target.value)}
              className="mt-2 w-full rounded-2xl border border-slate-300 bg-slate-50 px-4 py-3"
            >
              <option value="received">Incoming stock</option>
              <option value="removed">Outgoing stock</option>
              <option value="adjusted">Set actual stock balance</option>
            </select>
          </label>
          <label className="block text-sm font-medium text-slate-700">
            {type === 'adjusted' ? 'Actual balance (kg)' : 'Quantity (kg)'}
            <input
              type="number"
              min={type === 'adjusted' ? '0' : '0.001'}
              step="0.001"
              value={quantityKg}
              onChange={(event) => setQuantityKg(event.target.value)}
              required
              className="mt-2 w-full rounded-2xl border border-slate-300 bg-slate-50 px-4 py-3"
            />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Reason
            <input
              type="text"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={300}
              required
              placeholder="e.g. supplier delivery or damaged goods"
              className="mt-2 w-full rounded-2xl border border-slate-300 bg-slate-50 px-4 py-3"
            />
          </label>
          <button
            type="submit"
            disabled={saving || loading || products.length === 0}
            className="w-full rounded-2xl bg-slate-900 px-4 py-3 font-semibold text-white hover:bg-slate-700 disabled:opacity-60"
          >
            {saving ? 'Saving…' : 'Save stock movement'}
          </button>
        </form>

        <div className="rounded-3xl bg-white p-5 shadow-soft">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-lg font-semibold">Product stock</h3>
              <p className="text-sm text-slate-500">{products.length} products</p>
            </div>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search products"
              className="rounded-2xl border border-slate-300 bg-slate-50 px-4 py-2"
            />
          </div>
          {loading ? (
            <p className="rounded-2xl bg-slate-50 p-8 text-center text-slate-500">Loading stock…</p>
          ) : filteredProducts.length === 0 ? (
            <p className="rounded-2xl bg-slate-50 p-8 text-center text-slate-500">No products found.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="px-3 py-3">Product</th>
                    <th className="px-3 py-3">Stock (kg)</th>
                    <th className="px-3 py-3">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProducts.map((product) => (
                    <tr key={product._id} className="border-b border-slate-100">
                      <td className="px-3 py-3 font-medium">{product.name}</td>
                      <td className="px-3 py-3">{product.quantityKg.toFixed(3)}</td>
                      <td className="px-3 py-3">
                        {product.stockInitialized
                          ? <span className="text-emerald-700">Tracked</span>
                          : <span className="text-amber-700">Not initialized</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <div className="rounded-3xl bg-white p-5 shadow-soft">
        <h3 className="text-lg font-semibold">Recent stock movements</h3>
        {movements.length === 0 ? (
          <p className="mt-3 rounded-2xl bg-slate-50 p-6 text-center text-sm text-slate-500">
            No stock movements yet. Initialize stock or record a movement.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="px-3 py-3">Date</th>
                  <th className="px-3 py-3">Product</th>
                  <th className="px-3 py-3">Action</th>
                  <th className="px-3 py-3">Change (kg)</th>
                  <th className="px-3 py-3">Balance (kg)</th>
                  <th className="px-3 py-3">Reason</th>
                </tr>
              </thead>
              <tbody>
                {movements.map((movement) => (
                  <tr key={movement._id} className="border-b border-slate-100">
                    <td className="whitespace-nowrap px-3 py-3">{new Date(movement.createdAt).toLocaleString()}</td>
                    <td className="px-3 py-3">{movement.productId?.name || 'Deleted product'}</td>
                    <td className="px-3 py-3 capitalize">{movement.type}</td>
                    <td className="px-3 py-3">{movement.deltaKg > 0 ? '+' : ''}{movement.deltaKg.toFixed(3)}</td>
                    <td className="px-3 py-3">{movement.balanceKg.toFixed(3)}</td>
                    <td className="px-3 py-3">{movement.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

function AccountsManagement({ currentUser }) {
  const [accounts, setAccounts] = useState([]);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'User' });
  const [roleDrafts, setRoleDrafts] = useState({});
  const [passwordAccount, setPasswordAccount] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingAccountId, setSavingAccountId] = useState('');
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const loadAccounts = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/users');
      setAccounts(response.data);
      setRoleDrafts(Object.fromEntries(response.data.map((account) => [account.id, account.role])));
    } catch (requestError) {
      console.error(requestError);
      setError(requestError?.response?.data?.message || 'Unable to load accounts.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAccounts();
  }, []);

  const handleCreateAccount = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setStatus('');
    try {
      await api.post('/users', form);
      setForm({ name: '', email: '', password: '', role: 'User' });
      setStatus('Account created successfully.');
      await loadAccounts();
    } catch (requestError) {
      console.error(requestError);
      setError(requestError?.response?.data?.message || 'Unable to create account.');
    } finally {
      setSaving(false);
    }
  };

  const handleRoleSave = async (account) => {
    setSavingAccountId(account.id);
    setError('');
    setStatus('');
    try {
      await api.patch(`/users/${account.id}`, {
        name: account.name,
        email: account.email,
        role: roleDrafts[account.id] || account.role,
      });
      setStatus(`Updated ${account.name}'s account role.`);
      await loadAccounts();
    } catch (requestError) {
      console.error(requestError);
      setError(requestError?.response?.data?.message || 'Unable to update account.');
    } finally {
      setSavingAccountId('');
    }
  };

  const handlePasswordReset = async (event) => {
    event.preventDefault();
    if (!passwordAccount) return;
    setSavingAccountId(passwordAccount.id);
    setError('');
    setStatus('');
    try {
      const response = await api.patch(`/users/${passwordAccount.id}/password`, { password: newPassword });
      setPasswordAccount(null);
      setNewPassword('');
      setStatus(response.data.message);
    } catch (requestError) {
      console.error(requestError);
      setError(requestError?.response?.data?.message || 'Unable to reset password.');
    } finally {
      setSavingAccountId('');
    }
  };

  const handleDelete = async (account) => {
    if (!window.confirm(`Delete the account for ${account.name} (${account.email})? They will no longer be able to sign in.`)) {
      return;
    }
    setSavingAccountId(account.id);
    setError('');
    setStatus('');
    try {
      const response = await api.delete(`/users/${account.id}`);
      setAccounts((previous) => previous.filter((item) => item.id !== account.id));
      setStatus(response.data.message);
      if (passwordAccount?.id === account.id) setPasswordAccount(null);
    } catch (requestError) {
      console.error(requestError);
      setError(requestError?.response?.data?.message || 'Unable to delete account.');
    } finally {
      setSavingAccountId('');
    }
  };

  const filteredAccounts = accounts.filter((account) => {
    const query = search.trim().toLowerCase();
    return !query
      || account.name.toLowerCase().includes(query)
      || account.email.toLowerCase().includes(query)
      || account.role.toLowerCase().includes(query);
  });

  return (
    <section className="mt-6 space-y-5">
      <div className="rounded-3xl bg-white p-5 shadow-soft">
        <h2 className="text-xl font-semibold">Create account</h2>
        <p className="mt-1 text-sm text-slate-500">Add a user or admin account for your team.</p>
        <form onSubmit={handleCreateAccount} className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <label className="block text-sm font-medium text-slate-700">
            Name
            <input
              type="text"
              value={form.name}
              onChange={(event) => setForm((previous) => ({ ...previous, name: event.target.value }))}
              maxLength={80}
              autoComplete="name"
              required
              className="mt-2 w-full rounded-2xl border border-slate-300 bg-slate-50 px-4 py-3"
            />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Email
            <input
              type="email"
              value={form.email}
              onChange={(event) => setForm((previous) => ({ ...previous, email: event.target.value }))}
              maxLength={254}
              autoComplete="email"
              required
              className="mt-2 w-full rounded-2xl border border-slate-300 bg-slate-50 px-4 py-3"
            />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Temporary password
            <input
              type="password"
              value={form.password}
              onChange={(event) => setForm((previous) => ({ ...previous, password: event.target.value }))}
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              required
              className="mt-2 w-full rounded-2xl border border-slate-300 bg-slate-50 px-4 py-3"
            />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Role
            <select
              value={form.role}
              onChange={(event) => setForm((previous) => ({ ...previous, role: event.target.value }))}
              className="mt-2 w-full rounded-2xl border border-slate-300 bg-slate-50 px-4 py-3"
            >
              <option value="User">User</option>
              <option value="Admin">Admin</option>
            </select>
          </label>
          <button
            type="submit"
            disabled={saving}
            className="self-end rounded-2xl bg-sky-600 px-4 py-3 font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
          >
            {saving ? 'Creating…' : 'Create account'}
          </button>
        </form>
      </div>

      <div className="rounded-3xl bg-white p-5 shadow-soft">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-xl font-semibold">Accounts</h2>
            <p className="mt-1 text-sm text-slate-500">{accounts.length} total accounts</p>
          </div>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search name, email, or role"
            className="rounded-2xl border border-slate-300 bg-slate-50 px-4 py-3"
          />
        </div>

        {error && <p role="alert" className="mb-4 rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
        {status && <p role="status" className="mb-4 rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{status}</p>}

        {passwordAccount && (
          <form onSubmit={handlePasswordReset} className="mb-4 flex flex-col gap-3 rounded-2xl bg-sky-50 p-4 sm:flex-row sm:items-end">
            <label className="flex-1 text-sm font-medium text-slate-700">
              New password for {passwordAccount.name}
              <input
                type="password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                required
                className="mt-2 w-full rounded-2xl border border-slate-300 bg-white px-4 py-3"
              />
            </label>
            <button type="submit" disabled={savingAccountId === passwordAccount.id} className="rounded-2xl bg-sky-600 px-4 py-3 font-semibold text-white disabled:opacity-60">
              {savingAccountId === passwordAccount.id ? 'Saving…' : 'Reset password'}
            </button>
            <button type="button" onClick={() => { setPasswordAccount(null); setNewPassword(''); }} className="rounded-2xl border border-slate-300 px-4 py-3 font-semibold text-slate-700">
              Cancel
            </button>
          </form>
        )}

        {loading ? (
          <p className="rounded-2xl bg-slate-50 p-8 text-center text-slate-500">Loading accounts…</p>
        ) : filteredAccounts.length === 0 ? (
          <p className="rounded-2xl bg-slate-50 p-8 text-center text-slate-500">No accounts found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="px-3 py-3">Name</th>
                  <th className="px-3 py-3">Email</th>
                  <th className="px-3 py-3">Role</th>
                  <th className="px-3 py-3">Created</th>
                  <th className="px-3 py-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredAccounts.map((account) => (
                  <tr key={account.id} className="border-b border-slate-100">
                    <td className="px-3 py-3 font-medium">{account.name}</td>
                    <td className="px-3 py-3">{account.email}</td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-2">
                        <select
                          value={roleDrafts[account.id] || account.role}
                          onChange={(event) => setRoleDrafts((previous) => ({ ...previous, [account.id]: event.target.value }))}
                          disabled={account.id === currentUser?.id}
                          className="rounded-xl border border-slate-300 bg-white px-2 py-2 disabled:bg-slate-100"
                        >
                          <option value="User">User</option>
                          <option value="Admin">Admin</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => handleRoleSave(account)}
                          disabled={savingAccountId === account.id || account.id === currentUser?.id || roleDrafts[account.id] === account.role}
                          className="rounded-xl border border-slate-300 px-3 py-2 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                        >
                          Save
                        </button>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">{new Date(account.createdAt).toLocaleDateString()}</td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => { setPasswordAccount(account); setNewPassword(''); setError(''); }}
                          disabled={savingAccountId === account.id}
                          className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 font-semibold text-sky-700 hover:bg-sky-100 disabled:opacity-50"
                        >
                          Reset password
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(account)}
                          disabled={savingAccountId === account.id || account.id === currentUser?.id}
                          className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

function CRMManagement() {
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState({ name: '', phone: '' });
  const [selectedPhone, setSelectedPhone] = useState('');
  const [purchaseHistory, setPurchaseHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');

  const loadCustomers = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/customers');
      setCustomers(response.data);
    } catch (requestError) {
      console.error(requestError);
      setError(requestError?.response?.data?.message || 'Unable to load CRM customers.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCustomers();
  }, []);

  const handleCreateCustomer = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setStatus('');
    try {
      await api.post('/customers', {
        name: form.name.trim(),
        phone: form.phone,
      });
      setForm({ name: '', phone: '' });
      setStatus('Customer added to CRM.');
      await loadCustomers();
    } catch (requestError) {
      console.error(requestError);
      setError(requestError?.response?.data?.message || 'Unable to add customer.');
    } finally {
      setSaving(false);
    }
  };

  const handleShowHistory = async (customer) => {
    if (selectedPhone === customer.phone) {
      setSelectedPhone('');
      setPurchaseHistory([]);
      return;
    }

    setSelectedPhone(customer.phone);
    setHistoryLoading(true);
    setError('');
    try {
      const response = await api.get(`/customers/${customer.phone}/history`);
      setPurchaseHistory(response.data);
    } catch (requestError) {
      console.error(requestError);
      setError(requestError?.response?.data?.message || 'Unable to load purchase history.');
    } finally {
      setHistoryLoading(false);
    }
  };

  const filteredCustomers = customers.filter((customer) => {
    const query = search.trim().toLowerCase();
    return !query
      || customer.name.toLowerCase().includes(query)
      || customer.phone.includes(query);
  });
  const totalPurchases = customers.reduce((sum, customer) => sum + customer.billCount, 0);

  return (
    <section className="mt-6 space-y-5">
      <div className="rounded-3xl bg-white p-5 shadow-soft">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-xl font-semibold">Customer Relationship Management</h2>
            <p className="mt-1 text-sm text-slate-500">Customers from bills appear here automatically. Add a customer to keep their profile ready for future billing.</p>
          </div>
          <p className="text-sm font-medium text-slate-600">{customers.length} customers · {totalPurchases} bills</p>
        </div>

        <form onSubmit={handleCreateCustomer} className="mt-5 grid gap-4 sm:grid-cols-[1fr_1fr_auto]">
          <label className="block text-sm font-medium text-slate-700">
            Customer name
            <input
              type="text"
              value={form.name}
              onChange={(event) => setForm((previous) => ({ ...previous, name: event.target.value }))}
              maxLength={120}
              autoComplete="name"
              required
              className="mt-2 w-full rounded-2xl border border-slate-300 bg-slate-50 px-4 py-3"
            />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            10-digit phone
            <input
              type="tel"
              value={form.phone}
              onChange={(event) => setForm((previous) => ({
                ...previous,
                phone: event.target.value.replace(/[^0-9]/g, '').slice(0, 10),
              }))}
              inputMode="numeric"
              autoComplete="tel"
              maxLength={10}
              minLength={10}
              required
              className="mt-2 w-full rounded-2xl border border-slate-300 bg-slate-50 px-4 py-3"
            />
          </label>
          <button
            type="submit"
            disabled={saving}
            className="self-end rounded-2xl bg-sky-600 px-5 py-3 font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
          >
            {saving ? 'Adding…' : 'Add customer'}
          </button>
        </form>
      </div>

      <div className="rounded-3xl bg-white p-5 shadow-soft">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-xl font-semibold">Customers</h2>
            <p className="mt-1 text-sm text-slate-500">Bill totals and purchase history are matched by phone number.</p>
          </div>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search customer or phone"
            className="rounded-2xl border border-slate-300 bg-slate-50 px-4 py-3"
          />
        </div>

        {error && <p role="alert" className="mb-4 rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
        {status && <p role="status" className="mb-4 rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{status}</p>}

        {loading ? (
          <p className="rounded-2xl bg-slate-50 p-8 text-center text-slate-500">Loading customers…</p>
        ) : filteredCustomers.length === 0 ? (
          <p className="rounded-2xl bg-slate-50 p-8 text-center text-slate-500">No customers found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="px-3 py-3">Customer</th>
                  <th className="px-3 py-3">Phone</th>
                  <th className="px-3 py-3">Bills</th>
                  <th className="px-3 py-3">Total spend</th>
                  <th className="px-3 py-3">Last purchase</th>
                  <th className="px-3 py-3">History</th>
                </tr>
              </thead>
              <tbody>
                {filteredCustomers.map((customer) => (
                  <tr key={customer.id} className="border-b border-slate-100">
                    <td className="px-3 py-3 font-medium">{customer.name}</td>
                    <td className="whitespace-nowrap px-3 py-3">{customer.phone}</td>
                    <td className="px-3 py-3">{customer.billCount}</td>
                    <td className="whitespace-nowrap px-3 py-3">{formatCurrency(customer.totalSpend)}</td>
                    <td className="whitespace-nowrap px-3 py-3">
                      {customer.lastPurchase ? new Date(customer.lastPurchase).toLocaleDateString() : 'No purchases'}
                    </td>
                    <td className="px-3 py-3">
                      <button
                        type="button"
                        onClick={() => handleShowHistory(customer)}
                        disabled={historyLoading && selectedPhone === customer.phone}
                        className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 font-semibold text-sky-700 hover:bg-sky-100 disabled:opacity-50"
                      >
                        {selectedPhone === customer.phone ? 'Hide history' : 'View history'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {selectedPhone && (
          <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <h3 className="text-lg font-semibold">Purchase history · {selectedPhone}</h3>
            {historyLoading ? (
              <p className="mt-3 text-sm text-slate-500">Loading purchase history…</p>
            ) : purchaseHistory.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">No bills found for this customer yet.</p>
            ) : (
              <div className="mt-3 space-y-3">
                {purchaseHistory.map((bill) => (
                  <article key={bill.id} className="rounded-2xl bg-white p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold">{new Date(bill.createdAt).toLocaleString()}</p>
                      <p className="font-semibold text-slate-900">{formatCurrency(bill.totalAmount)}</p>
                    </div>
                    <ul className="mt-2 space-y-1 text-sm text-slate-600">
                      {bill.items.map((item, index) => (
                        <li key={`${bill.id}-${index}`}>
                          {item.name} · {item.quantity} {getTamilUnit(item.weightType)} · {formatCurrency(item.total)}
                        </li>
                      ))}
                    </ul>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

function App() {
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState([]);
  const [phone, setPhone] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [discount, setDiscount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [productLoading, setProductLoading] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [selectedWeightType, setSelectedWeightType] = useState('KG');
  const [selectedRate, setSelectedRate] = useState('');
  const [selectedQuantity, setSelectedQuantity] = useState('1');
  const [productSearch, setProductSearch] = useState('');
  const [token, setToken] = useState(() => localStorage.getItem(authTokenKey));
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState('');
  const [activeTab, setActiveTab] = useState('billing');
  const billRequestId = useRef(null);

  useEffect(() => {
    let active = true;

    if (!token) {
      setUser(null);
      setAuthLoading(false);
      return () => {
        active = false;
      };
    }

    api.get('/auth/me')
      .then((response) => {
        if (active) setUser(response.data);
      })
      .catch((err) => {
        if (!active) return;
        if (err?.response?.status === 401) {
          localStorage.removeItem(authTokenKey);
          setToken(null);
          setAuthError('Your session expired. Please sign in again.');
        } else {
          console.error(err);
          setAuthError('Unable to verify your session. Check your connection and try again.');
        }
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token]);

  useEffect(() => {
    const search = productSearch.trim();
    if (!user || !search) {
      setProducts([]);
      setProductLoading(false);
      return undefined;
    }

    setProducts([]);
    setProductLoading(true);
    setError('');
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      try {
        const response = await api.get('/products', {
          params: { search },
          signal: controller.signal,
        });
        setProducts(response.data);
      } catch (err) {
        if (controller.signal.aborted) return;
        console.error(err);
        setError(err?.response?.data?.message || 'Unable to search products.');
      } finally {
        if (!controller.signal.aborted) setProductLoading(false);
      }
    }, 250);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [productSearch, user]);

  const subtotal = useMemo(() => cart.reduce((sum, item) => sum + item.total, 0), [cart]);
  const totalAmount = Math.max(0, subtotal - discount);

  const handleAuthenticated = ({ token: nextToken, user: nextUser }) => {
    localStorage.setItem(authTokenKey, nextToken);
    setAuthError('');
    setToken(nextToken);
    setUser(nextUser);
  };

  const handleLogout = () => {
    localStorage.removeItem(authTokenKey);
    billRequestId.current = null;
    setToken(null);
    setUser(null);
    setActiveTab('billing');
    setProducts([]);
    setCart([]);
    setProductSearch('');
    setStatus('');
    setError('');
  };

  const addToCart = (product, weightType = 'KG', customRate, quantity = 1) => {
    setError('');
    billRequestId.current = null;
    setCart((previous) => {
      const exists = previous.some(
        (item) => item.name === product.name && item.weightType === weightType
      );
      if (exists) {
        return previous;
      }

      const rate = customRate ?? (weightType === 'PADI' ? product.ratePerPadi : product.ratePerKg);
      const newItem = {
        id: `${product._id}-${weightType}-${Date.now()}`,
        productId: product._id,
        name: product.name,
        tamilName: product.tamilName || product.name,
        weightType,
        rate,
        quantity,
        ratePerKg: product.ratePerKg,
        ratePerPadi: product.ratePerPadi,
        total: rate * quantity,
      };

      return [...previous, newItem];
    });
  };

  const handleProductClick = (product) => {
    const matchingItems = cart.filter((item) => item.name === product.name);
    const hasKG = matchingItems.some((item) => item.weightType === 'KG');
    const hasPADI = matchingItems.some((item) => item.weightType === 'PADI');

    if (matchingItems.length === 0) {
      setSelectedProduct(product);
      setSelectedWeightType('KG');
      setSelectedRate(String(product.ratePerKg));
      setSelectedQuantity('1');
      return;
    }

    if (matchingItems.length === 1) {
      if (!hasKG) {
        addToCart(product, 'KG');
        return;
      }
      if (!hasPADI) {
        addToCart(product, 'PADI');
        return;
      }
    }

    window.alert('Item already exists in bill');
    setError('Item already exists in bill');
  };

  const confirmWeightSelection = () => {
    if (!selectedProduct) return;
    const rate = Number(selectedRate);
    if (!Number.isFinite(rate) || rate < 0) {
      setError('Enter a valid product price.');
      return;
    }

    const quantity = Number(selectedQuantity);
    if (!Number.isInteger(quantity) || quantity < 1) {
      setError('Enter a valid quantity of at least 1.');
      return;
    }

    addToCart(selectedProduct, selectedWeightType, rate, quantity);
    setSelectedProduct(null);
    setSelectedRate('');
    setSelectedQuantity('1');
  };

  const closeWeightSelection = () => {
    setSelectedProduct(null);
    setSelectedRate('');
    setSelectedQuantity('1');
  };

  const updateQuantity = (index, value) => {
    billRequestId.current = null;
    setCart((previous) => {
      const updated = [...previous];
      const item = { ...updated[index] };
      item.quantity = Math.max(1, Math.floor(clampNumber(value)));
      item.total = clampNumber(item.rate * item.quantity);
      updated[index] = item;
      return updated;
    });
  };

  const updateRate = (index, value) => {
    billRequestId.current = null;
    setCart((previous) => {
      const updated = [...previous];
      const item = { ...updated[index] };
      item.rate = clampNumber(value);
      item.total = clampNumber(item.rate * item.quantity);
      updated[index] = item;
      return updated;
    });
  };

  const updateWeightType = (index, value) => {
    billRequestId.current = null;
    setCart((previous) => {
      const updated = [...previous];
      const item = { ...updated[index] };
      const newRate = value === 'PADI' ? item.ratePerPadi : item.ratePerKg;
      item.weightType = value;
      item.rate = newRate;
      item.total = clampNumber(item.rate * item.quantity);
      updated[index] = item;
      return updated;
    });
  };

  const removeItem = (id) => {
    billRequestId.current = null;
    setCart((previous) => previous.filter((item) => item.id !== id));
  };

  const clearStatus = () => {
    setStatus('');
    setError('');
  };

  const validatePhone = (value) => /^[0-9]{10}$/.test(value);

  const createBillPayload = (action) => {
    if (!billRequestId.current) billRequestId.current = crypto.randomUUID();
    return {
      requestId: billRequestId.current,
      action,
      phone,
      customerName: customerName.trim(),
      items: cart.map(({ productId, rate, quantity, weightType }) => ({
        productId,
        rate,
        quantity,
        weightType,
      })),
      totalAmount,
    };
  };

  const handleSendBill = async () => {
    clearStatus();

    if (cart.length === 0) {
      setError('Add at least one bill item before sending.');
      return;
    }

    if (!customerName.trim()) {
      setError('Enter customer name.');
      return;
    }

    if (!validatePhone(phone)) {
      setError('Enter a valid 10-digit phone number.');
      return;
    }

    const whatsappWindow = window.open('', '_blank');
    if (!whatsappWindow) {
      setError('Unable to open WhatsApp. Please allow popups and try again.');
      return;
    }

    try {
      setLoading(true);
      const payload = createBillPayload('send');
      const response = await api.post('/send-bill', payload);
      billRequestId.current = null;
      const whatsappLink = response.data.whatsappLink;
      setStatus('Bill ready. Opening WhatsApp...');
      whatsappWindow.location.href = whatsappLink;
    } catch (err) {
      console.error(err);
      if (whatsappWindow && !whatsappWindow.closed) whatsappWindow.close();
      setError(err?.response?.data?.message || err.message || 'Unable to send bill.');
    } finally {
      setLoading(false);
    }
  };

  const handlePrintBill = async () => {
    clearStatus();
    if (cart.length === 0) {
      setError('Add at least one bill item before printing.');
      return;
    }

    try {
      setLoading(true);
      await api.post('/send-bill', createBillPayload('print'));
      billRequestId.current = null;
      setStatus('Bill recorded and stock updated.');
      window.print();
    } catch (err) {
      console.error(err);
      setError(err?.response?.data?.message || err.message || 'Unable to record bill and update stock.');
    } finally {
      setLoading(false);
    }
  };

  const setQuickDiscount = (value) => {
    billRequestId.current = null;
    setDiscount((prev) => {
      const next = prev === value ? 0 : value;
      return Math.min(Math.max(next, 0), subtotal);
    });
  };

  if (authLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 text-slate-500">
        Verifying your account…
      </main>
    );
  }

  if (!user) {
    return <AuthPage onAuthenticated={handleAuthenticated} initialError={authError} />;
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto max-w-5xl px-4 pb-24 pt-6 sm:px-6 lg:px-8">
        <header className="sticky top-0 z-20 rounded-3xl border border-slate-200 bg-white/95 px-4 py-4 shadow-soft backdrop-blur-md">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <img src={logoSrc} alt="Grocery Billing" className="h-14 w-14 shrink-0 rounded-2xl object-contain" />
              <div className="min-w-0">
                <p className="text-xs uppercase tracking-[0.3em] text-sky-600">Weekly Market Billing</p>
                <h1 className="mt-2 text-xl font-semibold tracking-tight sm:text-2xl">Grocery / Pulses Shop</h1>
              </div>
            </div>
            <div className="flex items-center gap-3">
              {user.role === 'Admin' && (
                <span className="rounded-full bg-sky-100 px-3 py-1 text-xs font-semibold text-sky-800">
                  Admin
                </span>
              )}
              <span className="hidden text-sm font-medium text-slate-600 sm:inline">{user.name}</span>
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-2xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Sign out
              </button>
            </div>
          </div>


          {error && (
            <div className="mt-4 rounded-3xl bg-rose-50 px-4 py-3 text-sm text-rose-700 shadow-sm">{error}</div>
          )}
          {status && (
            <div className="mt-4 rounded-3xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700 shadow-sm">{status}</div>
          )}
        </header>

        <nav
          role="tablist"
          className="mt-5 flex gap-2 rounded-2xl bg-slate-200 p-1"
          aria-label="Account sections"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'billing'}
            onClick={() => setActiveTab('billing')}
            className={`flex-1 rounded-xl px-4 py-3 text-sm font-semibold ${activeTab === 'billing' ? 'bg-white text-sky-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
          >
            Billing
          </button>
          {user.role === 'Admin' && (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'stock'}
              onClick={() => setActiveTab('stock')}
              className={`flex-1 rounded-xl px-4 py-3 text-sm font-semibold ${activeTab === 'stock' ? 'bg-white text-sky-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
            >
              Stock Management
            </button>
          )}
          {user.role === 'Admin' && (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'accounts'}
              onClick={() => setActiveTab('accounts')}
              className={`flex-1 rounded-xl px-4 py-3 text-sm font-semibold ${activeTab === 'accounts' ? 'bg-white text-sky-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
            >
              Accounts Management
            </button>
          )}
          {user.role === 'Admin' && (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'crm'}
              onClick={() => setActiveTab('crm')}
              className={`flex-1 rounded-xl px-4 py-3 text-sm font-semibold ${activeTab === 'crm' ? 'bg-white text-sky-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
            >
              CRM
            </button>
          )}
        </nav>

        {activeTab === 'crm' && user.role === 'Admin' ? (
          <CRMManagement />
        ) : activeTab === 'accounts' && user.role === 'Admin' ? (
          <AccountsManagement currentUser={user} />
        ) : activeTab === 'stock' && user.role === 'Admin' ? (
          <StockManagement />
        ) : (
          <>
        <main className="mt-6 grid gap-6 lg:grid-cols-[1.3fr_0.9fr]">
          <section className="space-y-5">
            <div className="rounded-3xl bg-white p-4 shadow-soft">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-semibold">Products</h2>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-sm text-slate-600">
                  {products.length} results
                </span>
              </div>

              <label className="mb-4 block text-sm font-medium text-slate-700">
                Search products
                <input
                  type="search"
                  value={productSearch}
                  onChange={(event) => setProductSearch(event.target.value)}
                  placeholder="Search in English or Tamil"
                  className="mt-2 w-full rounded-2xl border border-slate-300 bg-slate-50 px-4 py-3 outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-200"
                />
              </label>

              {productLoading ? (
                <div className="rounded-3xl bg-slate-50 p-10 text-center text-slate-500">Searching products…</div>
              ) : !productSearch.trim() ? (
                <div className="rounded-3xl bg-slate-50 p-10 text-center text-slate-500">
                  Search by English or Tamil product name to find items.
                </div>
              ) : products.length === 0 ? (
                <div className="rounded-3xl bg-slate-50 p-10 text-center text-slate-500">No matching products found.</div>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {products.map((product) => (
                    <div
                      key={product._id}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleProductClick(product)}
                      className="flex cursor-pointer flex-col items-center justify-between rounded-3xl border border-slate-200 bg-slate-50 p-5 text-center shadow-sm transition hover:border-sky-300 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-200"
                    >
                      <div>
                        <p className="text-lg font-semibold">{product.tamilName || product.name}</p>
                        {product.tamilName && product.name !== product.tamilName && (
                          <p className="mt-2 text-sm text-slate-500">{product.name}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          handleProductClick(product);
                        }}
                        className="mt-4 w-full rounded-3xl bg-sky-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-sky-700"
                      >
                        Add
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-3xl bg-white p-4 shadow-soft">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-semibold">Billing Cart</h2>
                <span className="text-sm text-slate-500">Editable prices & units</span>
              </div>

              {cart.length === 0 ? (
                <div className="rounded-3xl bg-slate-50 p-10 text-center text-slate-500">Add items to the cart to start billing.</div>
              ) : (
                <div className="overflow-x-auto rounded-3xl border border-slate-200 bg-slate-50 p-4 shadow-sm">
                  <table className="min-w-full border-collapse text-center text-sm">
                    <thead>
                      <tr className="border-b border-slate-300 text-base font-semibold">
                        <th className="px-3 py-3">பொருள்</th>
                        <th className="px-3 py-3">அளவு</th>
                        <th className="px-3 py-3">அளவீடு</th>
                        <th className="px-3 py-3">விலை</th>
                        <th className="px-3 py-3">மொத்தம்</th>
                        <th className="px-3 py-3">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cart.map((item, index) => (
                        <tr key={item.id} className="border-b border-slate-200">
                          <td className="px-3 py-4 text-left align-middle text-base font-medium text-slate-800">
                            {item.tamilName || item.name}
                          </td>
                          <td className="px-3 py-4 align-middle">
                            <input
                              type="number"
                              min="1"
                              value={item.quantity}
                              onChange={(e) => updateQuantity(index, e.target.value)}
                              className="mx-auto w-20 rounded-3xl border border-slate-300 bg-white px-3 py-2 text-center text-sm outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-200"
                            />
                          </td>
                          <td className="px-3 py-4 align-middle">
                            <select
                              value={item.weightType}
                              onChange={(e) => updateWeightType(index, e.target.value)}
                              className="mx-auto w-24 rounded-3xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-200"
                            >
                              <option value="KG">{getTamilUnit('KG')}</option>
                              <option value="PADI">{getTamilUnit('PADI')}</option>
                            </select>
                          </td>
                          <td className="px-3 py-4 align-middle">
                            <input
                              type="number"
                              min="0"
                              value={item.rate}
                              onChange={(e) => updateRate(index, e.target.value)}
                              className="mx-auto w-24 rounded-3xl border border-slate-300 bg-white px-3 py-2 text-center text-sm outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-200"
                            />
                          </td>
                          <td className="px-3 py-4 align-middle font-semibold text-slate-700">
                            {formatCurrency(item.total)}
                          </td>
                          <td className="px-3 py-4 align-middle">
                            <button
                              type="button"
                              onClick={() => removeItem(item.id)}
                              className="rounded-3xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-100"
                            >
                              Remove
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  <div className="mt-4 flex flex-col gap-2 rounded-3xl bg-slate-100 px-4 py-4 text-right text-base font-semibold text-slate-800 sm:flex-row sm:justify-between sm:text-left">
                    <span className="text-sm text-slate-600">மொத்த தொகை:</span>
                    <span className="text-lg">{formatCurrency(totalAmount)}</span>
                  </div>
                </div>
              )}
            </div>
          </section>

          <aside className="space-y-5">
            <div className="rounded-3xl bg-white p-4 shadow-soft">
              <h2 className="text-lg font-semibold">Customer</h2>
              <p className="mt-2 text-sm text-slate-500">Enter phone number to send bill.</p>
              <label className="mt-4 block text-sm font-medium text-slate-700">
                Name
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => {
                    billRequestId.current = null;
                    setCustomerName(e.target.value);
                  }}
                  placeholder="Customer name"
                  className="mt-2 w-full rounded-3xl border border-slate-300 bg-slate-50 px-4 py-4 text-lg outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-200"
                />
              </label>

              <label className="mt-4 block text-sm font-medium text-slate-700">
                Phone
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => {
                    billRequestId.current = null;
                    setPhone(e.target.value.replace(/[^0-9]/g, '').slice(0, 10));
                  }}
                  placeholder="10-digit number"
                  className="mt-2 w-full rounded-3xl border border-slate-300 bg-slate-50 px-4 py-4 text-lg outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-200"
                />
              </label>
            </div>

            <div className="rounded-3xl bg-white p-4 shadow-soft">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-semibold">Bill Summary</h2>
                  <p className="text-sm text-slate-500">Review totals before sending.</p>
                </div>
              </div>

              <div className="space-y-3 rounded-3xl bg-slate-50 p-4 text-sm text-slate-700">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>{formatCurrency(subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Discount</span>
                  <span>-{formatCurrency(discount)}</span>
                </div>
                <div className="border-t border-slate-200 pt-4 text-base font-semibold">
                  <div className="flex justify-between">
                    <span>Total</span>
                    <span>{formatCurrency(totalAmount)}</span>
                  </div>
                </div>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {[5, 10].map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setQuickDiscount(value)}
                    className={`rounded-3xl px-4 py-3 text-sm font-semibold transition ${discount === value ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}
                  >
                    -{value}
                  </button>
                ))}
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={handleSendBill}
                  disabled={loading}
                  className="w-full rounded-3xl bg-sky-600 px-4 py-4 text-lg font-semibold text-white shadow-lg shadow-sky-200 transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loading ? 'Preparing bill…' : 'Send Bill'}
                </button>
                <button
                  type="button"
                  onClick={handlePrintBill}
                  disabled={loading || cart.length === 0}
                  className="w-full rounded-3xl border border-slate-300 bg-white px-4 py-4 text-lg font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Print Bill
                </button>
              </div>
            </div>

            <div className="rounded-3xl bg-white p-4 shadow-soft">
              <h2 className="text-lg font-semibold">Tips</h2>
              <ul className="mt-3 space-y-2 text-sm text-slate-600">
                <li>Tap any product card to add it to the bill instantly.</li>
                <li>Edit the rate directly when bargaining.</li>
                <li>Switch between KG and PADI instantly.</li>
              </ul>
            </div>
          </aside>
        </main>

        {selectedProduct && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
            <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl">
              <h3 className="text-lg font-semibold">Select unit for {selectedProduct.tamilName || selectedProduct.name}</h3>
              {selectedProduct.tamilName && (
                <p className="mt-2 text-sm text-slate-500">{selectedProduct.tamilName}</p>
              )}
              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedWeightType('KG');
                    setSelectedRate(String(selectedProduct.ratePerKg));
                    setError('');
                  }}
                  aria-pressed={selectedWeightType === 'KG'}
                  className={`flex flex-col items-center gap-1 rounded-3xl px-4 py-4 text-sm font-semibold transition ${selectedWeightType === 'KG' ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}
                >
                  <span>{getTamilUnit('KG')} (KG)</span>
                  <span className="text-base">{formatCurrency(selectedProduct.ratePerKg)}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedWeightType('PADI');
                    setSelectedRate(String(selectedProduct.ratePerPadi));
                    setError('');
                  }}
                  aria-pressed={selectedWeightType === 'PADI'}
                  className={`flex flex-col items-center gap-1 rounded-3xl px-4 py-4 text-sm font-semibold transition ${selectedWeightType === 'PADI' ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}
                >
                  <span>{getTamilUnit('PADI')} (PADI)</span>
                  <span className="text-base">{formatCurrency(selectedProduct.ratePerPadi)}</span>
                </button>
              </div>
              <label className="mt-5 block text-sm font-medium text-slate-700">
                Custom price ({selectedWeightType === 'KG' ? 'per KG' : 'per PADI'})
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={selectedRate}
                  onChange={(event) => {
                    setSelectedRate(event.target.value);
                    setError('');
                  }}
                  className="mt-2 w-full rounded-2xl border border-slate-300 bg-slate-50 px-4 py-3 text-lg outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-200"
                />
              </label>
              <label className="mt-4 block text-sm font-medium text-slate-700">
                Quantity ({selectedWeightType === 'KG' ? 'KG' : 'PADI'})
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={selectedQuantity}
                  onChange={(event) => {
                    setSelectedQuantity(event.target.value);
                    setError('');
                  }}
                  className="mt-2 w-full rounded-2xl border border-slate-300 bg-slate-50 px-4 py-3 text-lg outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-200"
                />
              </label>
              <p className="mt-3 text-right text-sm font-semibold text-slate-700">
                Total: {formatCurrency((Number(selectedRate) || 0) * (Number(selectedQuantity) || 0))}
              </p>
              {error && (
                <p role="alert" className="mt-3 text-sm text-rose-700">{error}</p>
              )}
              <button
                type="button"
                onClick={confirmWeightSelection}
                className="mt-5 w-full rounded-3xl bg-sky-600 px-4 py-3 text-sm font-semibold text-white hover:bg-sky-700"
              >
                Add to bill
              </button>
              <button
                type="button"
                onClick={closeWeightSelection}
                className="mt-3 w-full rounded-3xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        <section id="printable-bill" className="hidden print:block" aria-hidden="true">
          <div className="mx-auto max-w-[80mm] p-4 font-mono text-xs text-black">
            <header className="border-b border-dashed border-black pb-3 text-center">
              <img src={logoSrc} alt="Grocery Billing" className="mx-auto mb-2 h-24 w-24 object-contain" />
              <h1 className="text-lg font-bold">Babu Grocery Shop</h1>
              <p>Grocery / Pulses Shop</p>
              <p className="mt-2">{new Date().toLocaleString('en-IN')}</p>
            </header>

            {(customerName.trim() || phone) && (
              <div className="border-b border-dashed border-black py-3">
                {customerName.trim() && <p>Customer: {customerName.trim()}</p>}
                {phone && <p>Phone: {phone}</p>}
              </div>
            )}

            <table className="my-3 w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-black">
                  <th className="py-1">Item</th>
                  <th className="px-1 py-1 text-right">Qty</th>
                  <th className="px-1 py-1 text-right">Rate</th>
                  <th className="py-1 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {cart.map((item) => (
                  <tr key={item.id} className="border-b border-dashed border-slate-400">
                    <td className="py-2">
                      <span>{item.tamilName || item.name}</span>
                      <span className="block">{getTamilUnit(item.weightType)}</span>
                    </td>
                    <td className="px-1 py-2 text-right">{item.quantity}</td>
                    <td className="px-1 py-2 text-right">{formatCurrency(item.rate)}</td>
                    <td className="py-2 text-right">{formatCurrency(item.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="space-y-1 border-t border-dashed border-black pt-3 text-right">
              <p>Subtotal: {formatCurrency(subtotal)}</p>
              <p>Discount: -{formatCurrency(discount)}</p>
              <p className="pt-2 text-base font-bold">Total: {formatCurrency(totalAmount)}</p>
            </div>
            <footer className="mt-5 border-t border-dashed border-black pt-3 text-center">
              <p>நன்றி! மீண்டும் வருக!</p>
            </footer>
          </div>
        </section>
          </>
        )}
      </div>
    </div>
  );
}

export default App;
