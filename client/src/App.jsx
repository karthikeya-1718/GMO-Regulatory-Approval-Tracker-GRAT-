import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Check,
  ChevronRight,
  ClipboardCheck,
  Download,
  FileSearch,
  FlaskConical,
  History,
  LayoutDashboard,
  Loader2,
  Lock,
  LogOut,
  Minus,
  Plus,
  Search,
  ShieldCheck,
  Upload,
  Users,
  Bell,
  X,
  FileText,
  Menu
} from 'lucide-react';
import {
  Link,
  Navigate,
  NavLink,
  Route,
  BrowserRouter as Router,
  Routes,
  useNavigate,
  useParams,
  useSearchParams
} from 'react-router-dom';
import { jsPDF } from 'jspdf';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  Tooltip,
  XAxis,
  YAxis,
  Label
} from 'recharts';

const fallbackData = {
  users: [],
  companies: [],
  products: [],
  complianceRules: [],
  approvals: [],
  auditLogs: [],
  notifications: []
};

const stageLabels = {
  draft: 'Draft',
  rcgm: 'RCGM Review',
  geac: 'GEAC Review',
  fssai: 'FSSAI Review',
  approved: 'Approved'
};

const demoUsers = {
  company: { email: 'ops@navankur.bio', role: 'company', companyId: 'cmp_1', authority: null },
  officer: { email: 'reviewer.geac@gov.example', role: 'officer', companyId: null, authority: 'GEAC' },
  admin: { email: 'admin@biotrack.local', role: 'admin', companyId: null, authority: null }
};

const cropTypes = ['Rice', 'Wheat', 'Cotton', 'Maize', 'Soybean', 'Other'];
const gmoTypes = ['Herbicide Tolerant', 'Insect Resistant', 'Drought Tolerant', 'Stacked Trait', 'Other'];
const intendedUses = ['Food', 'Feed', 'Processing', 'Industrial'];
const documentTypes = [
  'trial_report',
  'biosafety_report',
  'risk_assessment',
  'environmental_assessment',
  'approval_certificate',
  'field_trial_data',
  'toxicology_report'
];

const ocrFieldLabels = {
  product_name: 'Product Name',
  approval_number: 'Approval Number',
  authority_name: 'Authority Name',
  issue_date: 'Issue Date',
  expiry_date: 'Expiry Date',
  certificate_id: 'Certificate ID',
  applicant_name: 'Applicant/Company Name',
  remarks: 'Conditions or Remarks'
};

const emptyOcrFields = Object.fromEntries(Object.keys(ocrFieldLabels).map((key) => [key, null]));
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8090';

function classNames(...values) {
  return values.filter(Boolean).join(' ');
}

function formatType(value = '') {
  return value.replaceAll('_', ' ');
}

function statusTone(status) {
  return {
    approved: 'border-biotech/40 bg-biotech/10 text-biotech',
    pending: 'border-sky-400/40 bg-sky-400/10 text-sky-200',
    changes_requested: 'border-warning/40 bg-warning/10 text-warning',
    rejected: 'border-danger/40 bg-danger/10 text-danger',
    draft: 'border-indigo-400/40 bg-indigo-400/10 text-indigo-200'
  }[status] || 'border-slate-500/40 bg-slate-500/10 text-slate-200';
}

function StatusBadge({ status }) {
  return (
    <span className={classNames('rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide', statusTone(status))}>
      {formatType(status)}
    </span>
  );
}

function MeasuredChart({ children, height = 230 }) {
  const containerRef = useRef(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    if (!containerRef.current) return undefined;
    const observer = new ResizeObserver(([entry]) => {
      const width = Math.floor(entry.contentRect.width);
      const nextHeight = Math.floor(entry.contentRect.height);
      if (width > 0 && nextHeight > 0) setSize({ width, height: nextHeight });
    });
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={containerRef} className="mt-2 min-w-0" style={{ height }}>
      {size.width > 0 && size.height > 0 ? children(size) : null}
    </div>
  );
}

function Pipeline({ currentStage, approvals = [], selectedStage, onSelectStage, overallStatus }) {
  const stageKeys = Object.keys(stageLabels);
  const currentIndex = stageKeys.indexOf(currentStage);

  return (
    <div className="relative overflow-hidden rounded-lg border border-slate-700/50 bg-panel/85 p-6 shadow-glow">
      <div className="absolute inset-0 bg-[linear-gradient(rgba(0,212,170,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(0,212,170,0.02)_1px,transparent_1px)] bg-[size:26px_26px]" />
      <div className="relative flex flex-col md:flex-row items-center justify-between gap-6 md:gap-4 min-w-[750px]">
        {stageKeys.map((stageKey, index) => {
          const approval = approvals.find((item) => item.stage === stageKey);
          
          let state = 'not_reached';
          if (approval) {
            state = approval.status; // pending, approved, rejected, changes_requested
          } else {
            if (index < currentIndex) state = 'approved';
            else if (index === currentIndex) {
              state = overallStatus === 'draft' ? 'pending' : (overallStatus || 'pending');
            } else {
              state = 'not_reached';
            }
          }

          // Special styling overrides
          const stateStyles = {
            not_reached: {
              border: 'border-slate-800 bg-night text-slate-600',
              text: 'text-slate-500',
              glow: ''
            },
            pending: {
              border: 'border-warning/70 bg-warning/10 text-warning animate-pulse-ring',
              text: 'text-warning font-semibold',
              glow: 'glow-yellow'
            },
            approved: {
              border: 'border-biotech/80 bg-biotech/10 text-biotech',
              text: 'text-biotech font-semibold',
              glow: 'glow-green'
            },
            rejected: {
              border: 'border-danger/80 bg-danger/10 text-danger',
              text: 'text-danger font-semibold',
              glow: 'glow-red'
            },
            changes_requested: {
              border: 'border-sky-400/80 bg-sky-400/10 text-sky-300',
              text: 'text-sky-300 font-semibold',
              glow: 'glow-blue'
            }
          }[state] || {
            border: 'border-slate-800 bg-night text-slate-600',
            text: 'text-slate-500',
            glow: ''
          };

          const isSelected = selectedStage === stageKey;
          const hasDetails = approval || index <= currentIndex || stageKey === 'draft';

          return (
            <div key={stageKey} className="flex flex-1 items-center w-full md:w-auto">
              <div 
                onClick={() => hasDetails && onSelectStage(stageKey)}
                title={
                  state === 'rejected' 
                    ? `Rejected: ${approval?.remarks || 'Dossier rejected'}` 
                    : state === 'changes_requested' 
                      ? `Changes Requested: ${approval?.remarks || 'Remarks provided'}` 
                      : `Click to view ${stageLabels[stageKey]} details`
                }
                className={classNames(
                  'group flex flex-col items-center gap-1.5 cursor-pointer transition-all duration-200 p-2.5 rounded-lg w-full md:w-28',
                  isSelected ? 'bg-panelSoft border border-slate-700/80' : 'hover:bg-slate-800/20'
                )}
              >
                <div
                  className={classNames(
                    'grid h-11 w-11 place-items-center rounded-full border font-mono text-sm transition-all duration-300',
                    stateStyles.border,
                    stateStyles.glow
                  )}
                >
                  {state === 'approved' ? <Check size={16} /> : index + 1}
                </div>
                <span className={classNames('font-display text-[11px] uppercase tracking-wide text-center', stateStyles.text)}>
                  {stageLabels[stageKey]}
                </span>
                
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-night border border-slate-800/80 text-slate-500 capitalize">
                  {state.replaceAll('_', ' ')}
                </span>
              </div>
              {index < stageKeys.length - 1 && (
                <div className={classNames(
                  'hidden md:block h-[2px] flex-grow mx-1',
                  index < currentIndex ? 'bg-biotech' : 'bg-slate-800'
                )} />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="text-xs font-semibold uppercase text-slate-500">{label}</span>
      <div className="mt-1">{children}</div>
    </label>
  );
}

function inputClass() {
  return 'h-10 w-full rounded-md border border-slate-700 bg-night px-3 text-sm text-ink outline-none focus:border-biotech';
}

function apiUrl(path, useDirectBase = false) {
  return useDirectBase ? `${API_BASE_URL}${path}` : path;
}

async function parseApiResponse(response) {
  const contentType = response.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  const payload = isJson ? await response.json() : await response.text();

  if (!response.ok) {
    const message = typeof payload === 'object' && payload?.message
      ? payload.message
      : `Request failed with status ${response.status}`;
    throw new Error(message);
  }

  if (!isJson) {
    throw new Error('API returned HTML instead of JSON. Retrying the backend directly.');
  }

  return payload;
}

async function apiFetch(path, options = {}) {
  try {
    return await parseApiResponse(await fetch(apiUrl(path), options));
  } catch (error) {
    if (!String(error.message || '').includes('HTML instead of JSON')) {
      throw error;
    }
    return parseApiResponse(await fetch(apiUrl(path, true), options));
  }
}

function NotificationBell({ notifications, show, onToggle, authUser, onMarkAllRead }) {
  const userNotifs = notifications.filter((n) => {
    if (authUser.role === 'company') return n.userId === 'usr_company_1';
    if (authUser.role === 'officer') {
      const officerIds = { RCGM: 'usr_rcgm_1', GEAC: 'usr_geac_1' };
      return n.userId === (officerIds[authUser.authority] || '');
    }
    return true;
  });
  const unreadCount = userNotifs.filter((n) => !n.isRead).length;
  const recent = userNotifs.slice(0, 10);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={onToggle}
        className="relative flex h-10 items-center gap-2 rounded-md border border-slate-700 bg-panel px-3 text-sm text-slate-300 hover:border-biotech/40 transition"
      >
        <Bell size={15} />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 grid h-5 w-5 place-items-center rounded-full bg-danger text-[10px] font-bold text-white animate-pulse">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>
      {show && (
        <div className="absolute right-0 top-12 z-50 w-96 rounded-lg border border-slate-700 bg-panel shadow-2xl shadow-black/40">
          <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
            <h4 className="font-display text-sm font-semibold">Notifications</h4>
            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button type="button" onClick={onMarkAllRead} className="text-[10px] text-biotech hover:underline">Mark all read</button>
              )}
              <button type="button" onClick={onToggle} className="text-slate-500 hover:text-slate-300"><X size={14} /></button>
            </div>
          </div>
          <div className="max-h-80 overflow-y-auto">
            {recent.length === 0 ? (
              <p className="p-4 text-sm text-slate-500">No notifications yet.</p>
            ) : (
              recent.map((n) => (
                <Link
                  key={n.id}
                  to={n.productId ? `/products/${n.productId}` : '#'}
                  onClick={onToggle}
                  className={classNames(
                    'block border-b border-slate-800/50 px-4 py-3 text-xs transition hover:bg-panelSoft',
                    n.isRead ? 'opacity-60' : ''
                  )}
                >
                  <div className="flex items-start gap-2">
                    <span className={classNames(
                      'mt-1 h-2 w-2 flex-shrink-0 rounded-full',
                      n.isRead ? 'bg-slate-600' : n.type === 'stage_rejected' ? 'bg-danger' : n.type === 'changes_requested' || n.type === 'missing_documents' ? 'bg-warning' : n.type === 'certificate_expiring' ? 'bg-orange-400' : 'bg-biotech'
                    )} />
                    <div>
                      <p className="text-slate-200 leading-relaxed">{n.message}</p>
                      <p className="mt-1 text-[10px] text-slate-500 font-mono">
                        {new Date(n.createdAt).toLocaleString()} · {n.type.replaceAll('_', ' ')}
                      </p>
                    </div>
                  </div>
                </Link>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function GlobalSearch({ products }) {
  const [query, setQuery] = useState('');
  const containerRef = useRef(null);
  const results = query.trim()
    ? products
        .filter((product) => {
          const haystack = [
            product.productName,
            product.company?.name,
            product.cropType
          ].join(' ').toLowerCase();
          return haystack.includes(query.trim().toLowerCase());
        })
        .slice(0, 8)
    : [];

  useEffect(() => {
    function handleClickOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setQuery('');
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div ref={containerRef} className="relative w-full min-w-[240px] max-w-md">
      <Search className="absolute left-3 top-3 text-slate-500" size={15} />
      <input
        className={`${inputClass()} pl-9`}
        placeholder="Search products, companies, crops"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {results.length > 0 && (
        <div className="absolute left-0 right-0 top-12 z-50 max-h-80 overflow-y-auto rounded-lg border border-slate-700 bg-panel shadow-2xl shadow-black/40">
          {results.map((product) => (
            <Link
              key={product.id}
              to={`/products/${product.id}`}
              onClick={() => setQuery('')}
              className="block border-b border-slate-800/60 px-4 py-3 text-sm transition hover:bg-panelSoft"
            >
              <span className="font-semibold text-ink">{product.productName}</span>
              <span className="mt-1 block text-xs text-slate-500">
                {product.company?.name || 'Unknown company'} · {product.cropType} · {stageLabels[product.currentStage]}
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function AppShell({ children, authUser, onLogout, notifications, showNotifications, onToggleNotifications, onMarkAllRead, data }) {
  const searchProducts = useVisibleProducts(data, authUser);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  return (
    <div className="flex min-h-screen bg-night text-ink overflow-hidden">
      {/* Sidebar */}
      <aside className={classNames(
        'flex flex-col bg-panel border-r border-slate-800 transition-all duration-300 z-20 flex-shrink-0',
        isSidebarOpen ? 'w-64' : 'w-0 overflow-hidden'
      )}>
        <div className="p-5 border-b border-slate-800 flex items-center justify-between shrink-0">
          <Link to="/dashboard" className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-lg border border-biotech/40 bg-biotech/10 text-biotech shadow-glow shrink-0">
              <FlaskConical size={20} />
            </div>
            {isSidebarOpen && (
              <div className="truncate">
                <h1 className="font-display text-2xl font-semibold tracking-normal truncate">BioTrack</h1>
              </div>
            )}
          </Link>
        </div>

        <nav className="p-4 flex flex-col gap-2 flex-grow overflow-y-auto">
          <span className="mb-4 rounded-full border border-biotech/40 bg-biotech/10 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-biotech self-start">
            {authUser.role}{authUser.authority ? ` / ${authUser.authority}` : ''}
          </span>

          <NavLink to="/dashboard" className={({ isActive }) => navClass(isActive)}>
            <LayoutDashboard size={15} /> Dashboard & Analytics
          </NavLink>
          <NavLink to="/products" className={({ isActive }) => navClass(isActive)}>
            <ClipboardCheck size={15} /> Products
          </NavLink>
          {authUser.role === 'officer' && (
            <NavLink to="/officer/dashboard" className={({ isActive }) => navClass(isActive)}>
              <ShieldCheck size={15} /> Review Queue
            </NavLink>
          )}
          {authUser.role === 'admin' && (
            <NavLink to="/admin" className={({ isActive }) => navClass(isActive)}>
              <Users size={15} /> Admin
            </NavLink>
          )}
        </nav>

        <div className="p-4 border-t border-slate-800 shrink-0">
           <button onClick={onLogout} className="flex w-full h-10 items-center justify-center gap-2 rounded-md border border-slate-700 bg-night px-3 text-sm font-semibold text-slate-300 hover:border-danger/40 hover:text-danger hover:bg-danger/10 transition">
             <LogOut size={15} /> Logout Session
           </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col h-screen overflow-hidden min-w-0">
        <header className="h-16 border-b border-slate-800 bg-panel flex items-center justify-between px-6 shrink-0">
          <div className="flex items-center gap-4">
            <button 
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="p-2 -ml-2 rounded-md hover:bg-slate-800 text-slate-400 hover:text-white transition"
            >
              <Menu size={20} />
            </button>
            {!isSidebarOpen && (
              <h2 className="font-display text-lg font-semibold tracking-normal text-slate-200">BioTrack</h2>
            )}
          </div>
          
          <div className="flex items-center gap-4">
            <div className="w-64 lg:w-80">
              <GlobalSearch products={searchProducts} />
            </div>
            <NotificationBell
               notifications={notifications}
               show={showNotifications}
               onToggle={onToggleNotifications}
               authUser={authUser}
               onMarkAllRead={onMarkAllRead}
            />
          </div>
        </header>
        <main className="flex-1 overflow-y-auto p-4 lg:p-6 bg-night">
          <div className="mx-auto max-w-[1500px]">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}

function navClass(isActive) {
  return classNames(
    'flex h-10 items-center gap-2 rounded-md border px-3 text-sm transition',
    isActive ? 'border-biotech bg-biotech/10 text-biotech' : 'border-slate-700 bg-panel text-slate-300'
  );
}

function AuthLayout({ children }) {
  return (
    <main className="grid min-h-screen place-items-center bg-night px-4 py-8 text-ink">
      <div className="w-full max-w-lg rounded-lg border border-slate-800 bg-panel p-6 shadow-glow">
        <div className="mb-6 flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-lg border border-biotech/40 bg-biotech/10 text-biotech">
            <FlaskConical size={21} />
          </div>
          <div>
            <h1 className="font-display text-2xl font-semibold">BioTrack</h1>
            <p className="text-sm text-slate-500">GMO verification portal</p>
          </div>
        </div>
        {children}
      </div>
    </main>
  );
}

function LoginPage({ onLogin }) {
  const [role, setRole] = useState('company');
  const navigate = useNavigate();

  function submit(event) {
    event.preventDefault();
    onLogin(demoUsers[role]);
    navigate('/dashboard');
  }

  return (
    <AuthLayout>
      <h2 className="font-display text-lg font-semibold">Login</h2>
      <form className="mt-4 space-y-4" onSubmit={submit}>
        <Field label="Demo role">
          <select className={inputClass()} value={role} onChange={(event) => setRole(event.target.value)}>
            <option value="company">Company User</option>
            <option value="officer">Regulatory Officer</option>
            <option value="admin">Admin</option>
          </select>
        </Field>
        <Field label="Email">
          <input className={inputClass()} value={demoUsers[role].email} readOnly />
        </Field>
        <Field label="Password">
          <input className={inputClass()} type="password" value="demo-password" readOnly />
        </Field>
        <button className="h-10 w-full rounded-md bg-biotech font-semibold text-night">Enter portal</button>
      </form>
      <p className="mt-4 text-sm text-slate-400">
        New company? <Link className="text-biotech" to="/register">Register here</Link>
      </p>
    </AuthLayout>
  );
}

function RegisterPage({ onLogin }) {
  const navigate = useNavigate();

  function submit(event) {
    event.preventDefault();
    onLogin({
      email: event.currentTarget.email.value,
      role: 'company',
      companyId: 'cmp_1',
      authority: null
    });
    navigate('/dashboard');
  }

  return (
    <AuthLayout>
      <h2 className="font-display text-lg font-semibold">Company Registration</h2>
      <form className="mt-4 grid gap-4" onSubmit={submit}>
        <Field label="Contact name"><input name="name" className={inputClass()} required /></Field>
        <Field label="Email"><input name="email" type="email" className={inputClass()} required /></Field>
        <Field label="Password"><input name="password" type="password" className={inputClass()} required /></Field>
        <Field label="Company name"><input name="companyName" className={inputClass()} required /></Field>
        <Field label="Registration number"><input name="registrationNumber" className={inputClass()} required /></Field>
        <button className="h-10 rounded-md bg-biotech font-semibold text-night">Create company account</button>
      </form>
      <p className="mt-4 text-sm text-slate-400">
        Already registered? <Link className="text-biotech" to="/login">Login</Link>
      </p>
    </AuthLayout>
  );
}

function ProtectedRoute({ authUser, children, allowedRoles }) {
  if (!authUser) return <Navigate to="/login" replace />;
  if (allowedRoles && !allowedRoles.includes(authUser.role)) return <Navigate to="/unauthorized" replace />;
  return children;
}

function UnauthorizedPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-night px-4 text-ink">
      <div className="max-w-md rounded-lg border border-danger/40 bg-panel p-6">
        <Lock className="text-danger" />
        <h1 className="mt-3 font-display text-xl font-semibold">Unauthorized</h1>
        <p className="mt-2 text-sm text-slate-400">Your current role cannot open this page.</p>
        <Link to="/dashboard" className="mt-4 inline-flex h-10 items-center rounded-md bg-biotech px-4 text-sm font-semibold text-night">
          Back to dashboard
        </Link>
      </div>
    </main>
  );
}

function useVisibleProducts(data, authUser) {
  return useMemo(() => {
    if (!authUser) return [];
    if (authUser.role === 'company') {
      return data.products.filter((product) => product.companyId === authUser.companyId);
    }
    if (authUser.role === 'officer') {
      return data.products.filter((product) => product.currentStage === authUser.authority.toLowerCase());
    }
    return data.products;
  }, [authUser, data.products]);
}

function CombinedDashboardPage({ data, authUser }) {
  const products = useVisibleProducts(data, authUser);
  const visibleIds = new Set(products.map((product) => product.id));
  const approvals = data.approvals.filter((approval) => visibleIds.has(approval.productId));

  // Metrics
  const approved = products.filter((product) => product.overallStatus === 'approved').length;
  const pending = products.filter((product) => product.overallStatus === 'pending').length;
  const rejected = products.filter((product) => product.overallStatus === 'rejected').length;
  const averageCompliance = products.length ? Math.round(products.reduce((sum, p) => sum + p.complianceScore, 0) / products.length) : 0;

  // Stage Data
  const stageData = Object.entries(stageLabels).map(([stage, label]) => ({
    stage: label, count: products.filter((product) => product.currentStage === stage).length
  }));

  // Monthly Approvals
  const monthly = approvals.reduce((acc, approval) => {
    const date = approval.actionedAt || products.find((p) => p.id === approval.productId)?.updatedAt;
    if (!date) return acc;
    const month = new Date(date).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
    if (!acc[month]) acc[month] = { month, total: 0, approved: 0 };
    acc[month].total += 1;
    if (approval.status === 'approved') acc[month].approved += 1;
    return acc;
  }, {});
  const approvalRateData = Object.values(monthly).map((item) => ({
    month: item.month, approvalRate: item.total ? Math.round((item.approved / item.total) * 100) : 0
  }));

  // Compliance Buckets
  const scoreBuckets = [
    { range: '0-20', min: 0, max: 20 },
    { range: '21-40', min: 21, max: 40 },
    { range: '41-60', min: 41, max: 60 },
    { range: '61-80', min: 61, max: 80 },
    { range: '81-100', min: 81, max: 100 }
  ].map((bucket) => ({
    range: bucket.range,
    products: products.filter((p) => p.complianceScore >= bucket.min && p.complianceScore <= bucket.max).length
  }));

  // Weekly Submissions
  const weeklySubmissions = products.reduce((acc, product) => {
    const date = new Date(product.updatedAt);
    const weekStart = new Date(date);
    weekStart.setDate(date.getDate() - date.getDay());
    const week = weekStart.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
    if (!acc[week]) acc[week] = { week, submissions: 0 };
    acc[week].submissions += 1;
    return acc;
  }, {});
  const timelineData = Object.values(weeklySubmissions);

  return (
    <div className="space-y-6 mt-2">
      <div className="rounded-lg border border-slate-800 bg-panel p-5">
        <h2 className="font-display text-xl font-semibold">Dashboard & Analytics</h2>
        <p className="mt-1 text-sm text-slate-500">Scope: {authUser.role}{authUser.authority ? ` / ${authUser.authority}` : ''}</p>
      </div>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <MetricCard icon={ClipboardCheck} label="Total Submissions" value={products.length} detail={authUser.role} />
        <MetricCard icon={ShieldCheck} label="Approved" value={approved} detail="Cleared" />
        <MetricCard icon={Activity} label="Pending" value={pending} detail="Queue" />
        <MetricCard icon={AlertTriangle} label="Rejected" value={rejected} detail="Blocked" />
        <MetricCard icon={BarChart3} label="Avg Compliance" value={`${averageCompliance}%`} detail="Score" />
      </section>

      <section className="grid gap-5 xl:grid-cols-2">
        <ChartPanel title="Products by Approval Stage">
          <p className="text-xs text-slate-500 mb-4">Shows the bottleneck of products currently stuck or approved at each regulatory phase.</p>
          <MeasuredChart height={260}>
            {({ width, height }) => (
              <BarChart data={stageData} width={width} height={height} margin={{ top: 10, right: 20, left: 0, bottom: 25 }}>
                <CartesianGrid stroke="#243044" vertical={false} strokeDasharray="3 3" />
                <XAxis dataKey="stage" stroke="#64748b" fontSize={11} tickMargin={10}>
                  <Label value="Regulatory Stages" offset={-20} position="insideBottom" fill="#94a3b8" fontSize={12} />
                </XAxis>
                <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} tickMargin={8}>
                   <Label value="Number of Products" angle={-90} position="insideLeft" offset={10} fill="#94a3b8" fontSize={12} style={{ textAnchor: 'middle' }} />
                </YAxis>
                <Tooltip contentStyle={tooltipStyle} cursor={{fill: '#1e293b'}} />
                <Bar dataKey="count" fill="url(#colorStage)" radius={[6, 6, 0, 0]} maxBarSize={50} />
                <defs>
                  <linearGradient id="colorStage" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#00d4aa" stopOpacity={0.9}/>
                    <stop offset="95%" stopColor="#00d4aa" stopOpacity={0.4}/>
                  </linearGradient>
                </defs>
              </BarChart>
            )}
          </MeasuredChart>
        </ChartPanel>

        <ChartPanel title="Historical Submissions Trend">
          <p className="text-xs text-slate-500 mb-4">Tracks the volume of new GMO applications submitted over time, aggregated by week.</p>
          <MeasuredChart height={260}>
            {({ width, height }) => (
              <AreaChart data={timelineData} width={width} height={height} margin={{ top: 10, right: 20, left: 0, bottom: 25 }}>
                <CartesianGrid stroke="#243044" vertical={false} strokeDasharray="3 3" />
                <XAxis dataKey="week" stroke="#64748b" fontSize={11} tickMargin={10}>
                  <Label value="Timeline (Weeks)" offset={-20} position="insideBottom" fill="#94a3b8" fontSize={12} />
                </XAxis>
                <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} tickMargin={8}>
                   <Label value="Submissions Count" angle={-90} position="insideLeft" offset={10} fill="#94a3b8" fontSize={12} style={{ textAnchor: 'middle' }} />
                </YAxis>
                <Tooltip contentStyle={tooltipStyle} />
                <Area type="monotone" dataKey="submissions" stroke="#38bdf8" strokeWidth={3} fill="url(#colorSubmissions)" />
                <defs>
                  <linearGradient id="colorSubmissions" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.4}/>
                    <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.0}/>
                  </linearGradient>
                </defs>
              </AreaChart>
            )}
          </MeasuredChart>
        </ChartPanel>

        <ChartPanel title="Overall Compliance Health">
          <p className="text-xs text-slate-500 mb-4">Groups all products by their automated compliance scores to identify high-risk submissions.</p>
          <MeasuredChart height={260}>
            {({ width, height }) => (
              <BarChart data={scoreBuckets} width={width} height={height} margin={{ top: 10, right: 20, left: 0, bottom: 25 }}>
                <CartesianGrid stroke="#243044" vertical={false} strokeDasharray="3 3" />
                <XAxis dataKey="range" stroke="#64748b" fontSize={11} tickMargin={10}>
                  <Label value="Compliance Score Range (%)" offset={-20} position="insideBottom" fill="#94a3b8" fontSize={12} />
                </XAxis>
                <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} tickMargin={8}>
                  <Label value="Products" angle={-90} position="insideLeft" offset={10} fill="#94a3b8" fontSize={12} style={{ textAnchor: 'middle' }} />
                </YAxis>
                <Tooltip contentStyle={tooltipStyle} cursor={{fill: '#1e293b'}} />
                <Bar dataKey="products" fill="url(#colorCompliance)" radius={[6, 6, 0, 0]} maxBarSize={50} />
                <defs>
                  <linearGradient id="colorCompliance" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.9}/>
                    <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0.4}/>
                  </linearGradient>
                </defs>
              </BarChart>
            )}
          </MeasuredChart>
        </ChartPanel>

        <ChartPanel title="Monthly Approval Rate (%)">
          <p className="text-xs text-slate-500 mb-4">Shows the percentage of products successfully approved versus rejected in a given month.</p>
          <MeasuredChart height={260}>
            {({ width, height }) => (
              <BarChart data={approvalRateData} width={width} height={height} margin={{ top: 10, right: 20, left: 0, bottom: 25 }}>
                <CartesianGrid stroke="#243044" vertical={false} strokeDasharray="3 3" />
                <XAxis dataKey="month" stroke="#64748b" fontSize={11} tickMargin={10}>
                  <Label value="Time (Months)" offset={-20} position="insideBottom" fill="#94a3b8" fontSize={12} />
                </XAxis>
                <YAxis stroke="#64748b" fontSize={11} domain={[0, 100]} tickMargin={8}>
                  <Label value="Approval Success Rate (%)" angle={-90} position="insideLeft" offset={10} fill="#94a3b8" fontSize={12} style={{ textAnchor: 'middle' }} />
                </YAxis>
                <Tooltip contentStyle={tooltipStyle} cursor={{fill: '#1e293b'}} />
                <Bar dataKey="approvalRate" fill="url(#colorApproval)" radius={[6, 6, 0, 0]} maxBarSize={50} />
                <defs>
                  <linearGradient id="colorApproval" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.9}/>
                    <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.4}/>
                  </linearGradient>
                </defs>
              </BarChart>
            )}
          </MeasuredChart>
        </ChartPanel>
      </section>
    </div>
  );
}

const tooltipStyle = { background: '#111827', border: '1px solid #334155', color: '#e2e8f0' };

function ChartPanel({ title, children }) {
  return (
    <div className="rounded-lg border border-slate-800 bg-panel p-4">
      <h3 className="font-display text-base font-semibold">{title}</h3>
      {children}
    </div>
  );
}

function MetricCard({ icon: Icon, label, value, detail }) {
  return (
    <div className="rounded-lg border border-slate-800 bg-panel p-4 transition hover:border-biotech/50 hover:shadow-glow">
      <div className="flex items-center justify-between">
        <Icon className="text-biotech" size={20} />
        <span className="font-mono text-[11px] uppercase text-slate-500">{detail}</span>
      </div>
      <div className="mt-4 font-display text-3xl font-semibold text-ink">{value}</div>
      <div className="mt-1 text-sm text-slate-400">{label}</div>
    </div>
  );
}

function ProductsPage({ data, authUser }) {
  const products = useVisibleProducts(data, authUser);
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get('q') || '';
  const status = searchParams.get('status') || 'all';
  const stage = searchParams.get('stage') || 'all';
  const crop = searchParams.get('crop') || 'all';
  const gmoType = searchParams.get('gmoType') || 'all';
  const scoreMin = searchParams.get('scoreMin') || '';
  const scoreMax = searchParams.get('scoreMax') || '';
  const dateFrom = searchParams.get('dateFrom') || '';
  const dateTo = searchParams.get('dateTo') || '';

  function updateFilter(key, value) {
    const next = new URLSearchParams(searchParams);
    if (!value || value === 'all') next.delete(key);
    else next.set(key, value);
    setSearchParams(next, { replace: true });
  }

  const filtered = products.filter((product) => {
    const text = [product.productName, product.company?.name, product.cropType].join(' ').toLowerCase();
    const matchesSearch = !search || text.includes(search.toLowerCase());
    const matchesStatus = status === 'all' || product.overallStatus === status;
    const matchesStage = stage === 'all' || product.currentStage === stage;
    const matchesCrop = crop === 'all' || product.cropType === crop;
    const matchesGmo = gmoType === 'all' || product.gmoType === gmoType;
    const score = Number(product.complianceScore || 0);
    const matchesScoreMin = !scoreMin || score >= Number(scoreMin);
    const matchesScoreMax = !scoreMax || score <= Number(scoreMax);
    const updatedAt = new Date(product.updatedAt).getTime();
    const matchesDateFrom = !dateFrom || updatedAt >= new Date(dateFrom).getTime();
    const matchesDateTo = !dateTo || updatedAt <= new Date(`${dateTo}T23:59:59`).getTime();
    return matchesSearch && matchesStatus && matchesStage && matchesCrop && matchesGmo && matchesScoreMin && matchesScoreMax && matchesDateFrom && matchesDateTo;
  });

  return (
    <section className="mt-5 rounded-lg border border-slate-800 bg-panel">
      <div className="flex flex-col gap-3 border-b border-slate-800 px-4 py-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="font-display text-lg font-semibold">Products</h2>
          <p className="text-sm text-slate-500">Search, filter, and open GMO verification files</p>
        </div>
        {authUser.role === 'company' && (
          <Link to="/products/add" className="flex h-10 items-center gap-2 rounded-md bg-biotech px-3 text-sm font-semibold text-night">
            <Plus size={16} /> Add Product
          </Link>
        )}
      </div>

      <div className="grid gap-3 border-b border-slate-800 p-4 lg:grid-cols-[1.3fr_repeat(4,150px)]">
        <div className="relative">
          <Search className="absolute left-3 top-3 text-slate-500" size={15} />
          <input className={`${inputClass()} pl-9`} placeholder="Search name, company, crop" value={search} onChange={(event) => updateFilter('q', event.target.value)} />
        </div>
        <select className={inputClass()} value={status} onChange={(event) => updateFilter('status', event.target.value)}>
          <option value="all">All status</option>
          <option value="draft">Draft</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="changes_requested">Changes requested</option>
        </select>
        <select className={inputClass()} value={stage} onChange={(event) => updateFilter('stage', event.target.value)}>
          <option value="all">All stages</option>
          {Object.entries(stageLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <select className={inputClass()} value={crop} onChange={(event) => updateFilter('crop', event.target.value)}>
          <option value="all">All crops</option>
          {cropTypes.map((value) => <option key={value} value={value}>{value}</option>)}
        </select>
        <select className={inputClass()} value={gmoType} onChange={(event) => updateFilter('gmoType', event.target.value)}>
          <option value="all">All GMO types</option>
          {gmoTypes.map((value) => <option key={value} value={value}>{value}</option>)}
          {[...new Set(products.map((product) => product.gmoType).filter(Boolean))]
            .filter((value) => !gmoTypes.includes(value))
            .map((value) => <option key={value} value={value}>{value}</option>)}
        </select>
      </div>

      <div className="grid gap-3 border-b border-slate-800 p-4 md:grid-cols-4">
        <input className={inputClass()} type="number" min="0" max="100" placeholder="Min score" value={scoreMin} onChange={(event) => updateFilter('scoreMin', event.target.value)} />
        <input className={inputClass()} type="number" min="0" max="100" placeholder="Max score" value={scoreMax} onChange={(event) => updateFilter('scoreMax', event.target.value)} />
        <input className={inputClass()} type="date" value={dateFrom} onChange={(event) => updateFilter('dateFrom', event.target.value)} />
        <input className={inputClass()} type="date" value={dateTo} onChange={(event) => updateFilter('dateTo', event.target.value)} />
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-left text-sm">
          <thead className="border-b border-slate-800 bg-night/60 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Crop</th>
              <th className="px-4 py-3">GMO Type</th>
              <th className="px-4 py-3">Stage</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Compliance</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((product) => (
              <tr key={product.id} className="border-b border-slate-800/70 hover:bg-panelSoft">
                <td className="px-4 py-3 font-semibold text-ink">{product.productName}</td>
                <td className="px-4 py-3 text-slate-300">{product.cropType}</td>
                <td className="px-4 py-3 text-slate-300">{product.gmoType}</td>
                <td className="px-4 py-3 font-mono uppercase text-biotech">{stageLabels[product.currentStage]}</td>
                <td className="px-4 py-3"><StatusBadge status={product.overallStatus} /></td>
                <td className="px-4 py-3 font-mono">{product.complianceScore}%</td>
                <td className="px-4 py-3">
                  <Link to={`/products/${product.id}`} className="inline-flex items-center gap-1 text-biotech">
                    Open <ChevronRight size={14} />
                  </Link>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan="7" className="px-4 py-8 text-center text-slate-500">No submissions match the active filters.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}


function OfficerDashboardPage({ data, authUser, onRefresh }) {
  const authority = authUser.authority?.toLowerCase();
  const pendingProducts = data.products.filter(
    (p) => p.currentStage === authority && p.overallStatus === 'pending'
  );

  return (
    <section className="mt-5 space-y-5">
      <div className="rounded-lg border border-warning/30 bg-warning/5 p-5">
        <h2 className="font-display text-xl font-semibold flex items-center gap-2">
          <ShieldCheck size={20} className="text-warning" />
          {authUser.authority} Review Queue
        </h2>
        <p className="text-sm text-slate-400 mt-1">
          Applications pending your review and approval decision.
        </p>
      </div>

      {pendingProducts.length === 0 ? (
        <div className="rounded-lg border border-slate-800 bg-panel p-8 text-center">
          <ShieldCheck size={32} className="mx-auto text-biotech opacity-50" />
          <p className="mt-3 text-slate-400">No applications pending at {authUser.authority} stage.</p>
        </div>
      ) : (
        <div className="rounded-lg border border-slate-800 bg-panel overflow-x-auto">
          <table className="w-full min-w-[800px] text-left text-sm">
            <thead className="border-b border-slate-800 bg-night/60 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Product Name</th>
                <th className="px-4 py-3">Company</th>
                <th className="px-4 py-3">Submitted</th>
                <th className="px-4 py-3">Compliance</th>
                <th className="px-4 py-3">Documents</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody>
              {pendingProducts.map((product) => (
                <tr key={product.id} className="border-b border-slate-800/70 hover:bg-panelSoft transition">
                  <td className="px-4 py-3 font-semibold text-ink">{product.productName}</td>
                  <td className="px-4 py-3 text-slate-300">{product.company?.name || '—'}</td>
                  <td className="px-4 py-3 text-slate-400 font-mono text-xs">
                    {new Date(product.updatedAt).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3">
                    <span className={classNames(
                      'font-mono font-semibold',
                      product.complianceScore >= 80 ? 'text-biotech' : product.complianceScore >= 50 ? 'text-warning' : 'text-danger'
                    )}>
                      {product.complianceScore}%
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-300">{product.documents?.length || 0}</td>
                  <td className="px-4 py-3">
                    <Link
                      to={`/officer/review/${product.id}`}
                      className="inline-flex items-center gap-1.5 rounded-md bg-warning/10 border border-warning/30 px-3 py-1.5 text-xs font-semibold text-warning hover:bg-warning/20 transition"
                    >
                      Review <ChevronRight size={12} />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function OfficerReviewPage({ data, authUser, onRefresh }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const product = data.products.find((item) => item.id === id);
  const [decision, setDecision] = useState('approved');
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [selectedDoc, setSelectedDoc] = useState(null);

  if (!product) {
    return <p className="mt-6 rounded-lg border border-slate-800 bg-panel p-4 text-slate-400">Product not found.</p>;
  }

  const compliance = product.compliance || { score: 0, missingDocuments: [], findings: [] };

  async function handleSubmit(e) {
    e.preventDefault();
    if (decision === 'rejected' && !remarks.trim()) {
      setError('Remarks are required when rejecting a dossier.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const response = await fetch(`/api/approvals/${product.id}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: decision,
          officerId: authUser.email,
          remarks: remarks || `${decision === 'approved' ? 'Approved' : decision === 'rejected' ? 'Rejected' : 'Changes requested'} by ${authUser.authority} officer.`
        })
      });
      if (!response.ok) throw new Error('Failed to submit');
      if (onRefresh) onRefresh();
      navigate('/officer/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="mt-5 space-y-5">
      <Link to="/officer/dashboard" className="inline-flex items-center gap-2 text-sm text-slate-400">
        <ArrowLeft size={15} /> Back to review queue
      </Link>

      <div className="rounded-lg border border-warning/30 bg-warning/5 p-4">
        <h2 className="font-display text-lg font-semibold flex items-center gap-2">
          <ShieldCheck size={18} className="text-warning" />
          Reviewing: {product.productName}
        </h2>
        <p className="text-xs text-slate-400 mt-1">
          {authUser.authority} Stage Review — make your assessment below.
        </p>
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        {/* Left Panel: Product Info + Compliance */}
        <div className="space-y-4">
          <div className="rounded-lg border border-slate-800 bg-panel p-4">
            <h3 className="font-display text-sm font-semibold text-biotech mb-3">Product Info</h3>
            <div className="space-y-2 text-xs">
              <div><span className="text-slate-500">Company:</span> <span className="text-slate-200 ml-1">{product.company?.name}</span></div>
              <div><span className="text-slate-500">Crop:</span> <span className="text-slate-200 ml-1">{product.cropType}</span></div>
              <div><span className="text-slate-500">GMO Type:</span> <span className="text-slate-200 ml-1">{product.gmoType}</span></div>
              <div><span className="text-slate-500">Intended Use:</span> <span className="text-slate-200 ml-1">{product.intendedUse}</span></div>
              <div><span className="text-slate-500">Description:</span> <p className="text-slate-300 mt-1 leading-relaxed">{product.description}</p></div>
            </div>
          </div>
          <CircularProgress score={product.complianceScore} />
          {compliance.missingDocuments?.length > 0 && (
            <div className="rounded-lg border border-danger/30 bg-danger/5 p-3">
              <p className="text-xs font-semibold text-danger mb-2">Missing Documents</p>
              <div className="flex flex-wrap gap-1.5">
                {compliance.missingDocuments.map((d) => (
                  <span key={d} className="inline-flex items-center gap-1 rounded bg-danger/10 border border-danger/30 px-2 py-0.5 text-[10px] text-danger capitalize">
                    <AlertTriangle size={10} /> {formatType(d)}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Center Panel: Documents */}
        <div className="space-y-3">
          <div className="rounded-lg border border-slate-800 bg-panel p-4">
            <h3 className="font-display text-sm font-semibold text-biotech mb-3 flex items-center gap-2">
              <FileSearch size={15} /> Submitted Documents ({product.documents?.length || 0})
            </h3>
            <div className="space-y-2">
              {(product.documents || []).map((doc) => (
                <button
                  type="button"
                  key={doc.id}
                  onClick={() => setSelectedDoc(doc)}
                  className={classNames(
                    'w-full text-left rounded-md border p-3 transition text-xs',
                    selectedDoc?.id === doc.id
                      ? 'border-biotech/50 bg-biotech/5'
                      : 'border-slate-800 bg-night hover:border-slate-700'
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold capitalize text-slate-200">{formatType(doc.documentType)}</span>
                    <span className="font-mono text-slate-500">v{doc.version}</span>
                  </div>
                  <p className="mt-1 text-slate-500">{new Date(doc.uploadedAt).toLocaleDateString()}</p>
                </button>
              ))}
              {(product.documents || []).length === 0 && (
                <p className="text-xs text-slate-500 p-2">No documents uploaded.</p>
              )}
            </div>
          </div>
        </div>

        {/* Right Panel: OCR Data */}
        <div className="space-y-3">
          <div className="rounded-lg border border-slate-800 bg-panel p-4">
            <h3 className="font-display text-sm font-semibold text-biotech mb-3 flex items-center gap-2">
              <FileText size={15} /> OCR Extracted Data
            </h3>
            {selectedDoc ? (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-300 capitalize mb-2">{formatType(selectedDoc.documentType)}</p>
                {Object.entries(selectedDoc.ocrExtractedData || {}).map(([key, value]) => (
                  <div key={key} className="rounded border border-slate-800 bg-night p-2">
                    <span className="text-[10px] text-slate-500 uppercase block">{key.replaceAll('_', ' ')}</span>
                    <span className="text-xs text-slate-200 font-mono">{value || '—'}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">Select a document to view extracted data.</p>
            )}
          </div>
        </div>
      </div>

      {/* Decision Panel */}
      <form onSubmit={handleSubmit} className="rounded-lg border border-warning/30 bg-panel p-5">
        <h3 className="font-display text-sm font-semibold text-warning flex items-center gap-2 mb-4">
          <ShieldCheck size={16} /> Officer Decision
        </h3>
        <div className="flex flex-wrap gap-4 mb-4">
          {[{ value: 'approved', label: 'Approve', color: 'peer-checked:border-biotech peer-checked:bg-biotech/10 peer-checked:text-biotech' },
            { value: 'rejected', label: 'Reject', color: 'peer-checked:border-danger peer-checked:bg-danger/10 peer-checked:text-danger' },
            { value: 'changes_requested', label: 'Request Changes', color: 'peer-checked:border-sky-400 peer-checked:bg-sky-400/10 peer-checked:text-sky-300' }
          ].map((opt) => (
            <label key={opt.value} className="cursor-pointer">
              <input
                type="radio"
                name="decision"
                value={opt.value}
                checked={decision === opt.value}
                onChange={() => setDecision(opt.value)}
                className="peer sr-only"
              />
              <span className={classNames(
                'inline-flex items-center gap-2 rounded-lg border-2 border-slate-700 px-4 py-2.5 text-sm font-semibold text-slate-400 transition',
                opt.color
              )}>
                {opt.label}
              </span>
            </label>
          ))}
        </div>
        <div className="mb-4">
          <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">
            Remarks {decision === 'rejected' && <span className="text-danger">*</span>}
          </label>
          <textarea
            className="w-full min-h-24 rounded-md border border-slate-700 bg-night p-3 text-sm text-ink outline-none focus:border-warning"
            placeholder="Enter your assessment remarks..."
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
          />
        </div>
        {error && <p className="text-xs text-danger mb-3">{error}</p>}
        <button
          type="submit"
          disabled={submitting}
          className={classNames(
            'inline-flex h-10 items-center gap-2 rounded-md px-5 text-sm font-semibold text-night transition disabled:opacity-55',
            decision === 'approved' ? 'bg-biotech' : decision === 'rejected' ? 'bg-danger' : 'bg-sky-400'
          )}
        >
          {submitting ? <Loader2 className="animate-spin" size={15} /> : <ShieldCheck size={15} />}
          Submit Decision
        </button>
      </form>
    </section>
  );
}

function AdminPanelPage({ data, authUser, onRefresh }) {
  const [tab, setTab] = useState('users');
  const [editingRuleId, setEditingRuleId] = useState(null);
  const [ruleDraft, setRuleDraft] = useState({ stage: 'rcgm', requiredDocumentType: 'trial_report', isMandatory: true });

  async function updateUser(userId, patch) {
    await fetch(`/api/admin/users/${userId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch)
    });
    onRefresh();
  }

  async function saveRule(event) {
    event.preventDefault();
    const method = editingRuleId ? 'PATCH' : 'POST';
    const url = editingRuleId ? `/api/admin/compliance-rules/${editingRuleId}` : '/api/admin/compliance-rules';
    await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(ruleDraft)
    });
    setEditingRuleId(null);
    setRuleDraft({ stage: 'rcgm', requiredDocumentType: 'trial_report', isMandatory: true });
    onRefresh();
  }

  async function deleteRule(ruleId) {
    await fetch(`/api/admin/compliance-rules/${ruleId}`, { method: 'DELETE' });
    onRefresh();
  }

  return (
    <section className="mt-5 space-y-5">
      <div className="rounded-lg border border-slate-800 bg-panel p-5">
        <h2 className="font-display text-xl font-semibold">Admin Panel</h2>
        <div className="mt-4 flex flex-wrap gap-2">
          {[
            ['users', 'Users'],
            ['rules', 'Compliance Rules'],
            ['submissions', 'All Submissions']
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setTab(value)}
              className={classNames(
                'h-9 rounded-md border px-3 text-sm font-semibold transition',
                tab === value ? 'border-biotech bg-biotech/10 text-biotech' : 'border-slate-700 text-slate-300'
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'users' && (
        <div className="rounded-lg border border-slate-800 bg-panel overflow-x-auto">
          <table className="w-full min-w-[980px] text-left text-sm">
            <thead className="border-b border-slate-800 bg-night/60 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Company/Authority</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.users.map((user) => {
                const company = data.companies.find((item) => item.id === user.companyId);
                return (
                  <tr key={user.id} className="border-b border-slate-800/70">
                    <td className="px-4 py-3 font-semibold text-ink">{user.email.split('@')[0]}</td>
                    <td className="px-4 py-3 text-slate-300">{user.email}</td>
                    <td className="px-4 py-3">
                      <select className={inputClass()} value={user.role} onChange={(event) => updateUser(user.id, { role: event.target.value })}>
                        <option value="company">Company</option>
                        <option value="officer">Officer</option>
                        <option value="admin">Admin</option>
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      {user.role === 'company' ? (
                        <select className={inputClass()} value={user.companyId || ''} onChange={(event) => updateUser(user.id, { companyId: event.target.value })}>
                          <option value="">No company</option>
                          {data.companies.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                        </select>
                      ) : user.role === 'officer' ? (
                        <select className={inputClass()} value={user.authority || ''} onChange={(event) => updateUser(user.id, { authority: event.target.value })}>
                          <option value="">No authority</option>
                          <option value="RCGM">RCGM</option>
                          <option value="GEAC">GEAC</option>
                          <option value="FSSAI">FSSAI</option>
                        </select>
                      ) : (
                        <span className="text-slate-500">{company?.name || 'Platform admin'}</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className={classNames('rounded-full px-2 py-1 text-xs font-semibold', user.isActive ? 'bg-biotech/10 text-biotech' : 'bg-danger/10 text-danger')}>
                        {user.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => updateUser(user.id, { isActive: !user.isActive })}
                        className="rounded-md border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-300"
                      >
                        {user.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'rules' && (
        <div className="space-y-4">
          <form onSubmit={saveRule} className="grid gap-3 rounded-lg border border-slate-800 bg-panel p-4 md:grid-cols-[160px_1fr_140px_auto]">
            <select className={inputClass()} value={ruleDraft.stage} onChange={(event) => setRuleDraft((current) => ({ ...current, stage: event.target.value }))}>
              {Object.keys(stageLabels).filter((stage) => stage !== 'draft' && stage !== 'approved').map((stage) => (
                <option key={stage} value={stage}>{stage.toUpperCase()}</option>
              ))}
            </select>
            <select className={inputClass()} value={ruleDraft.requiredDocumentType} onChange={(event) => setRuleDraft((current) => ({ ...current, requiredDocumentType: event.target.value }))}>
              {documentTypes.map((type) => <option key={type} value={type}>{formatType(type)}</option>)}
            </select>
            <label className="flex h-10 items-center gap-2 rounded-md border border-slate-700 bg-night px-3 text-sm text-slate-300">
              <input type="checkbox" checked={ruleDraft.isMandatory} onChange={(event) => setRuleDraft((current) => ({ ...current, isMandatory: event.target.checked }))} />
              Mandatory
            </label>
            <button className="h-10 rounded-md bg-biotech px-4 text-sm font-semibold text-night">
              {editingRuleId ? 'Save Rule' : 'Add Rule'}
            </button>
          </form>

          <div className="rounded-lg border border-slate-800 bg-panel overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-slate-800 bg-night/60 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Stage</th>
                  <th className="px-4 py-3">Required Document</th>
                  <th className="px-4 py-3">Mandatory?</th>
                  <th className="px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {data.complianceRules.map((rule) => (
                  <tr key={rule.id} className="border-b border-slate-800/70">
                    <td className="px-4 py-3 font-mono uppercase text-biotech">{rule.stage}</td>
                    <td className="px-4 py-3 text-slate-300">{formatType(rule.requiredDocumentType)}</td>
                    <td className="px-4 py-3">{rule.isMandatory ? 'Yes' : 'No'}</td>
                    <td className="px-4 py-3">
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingRuleId(rule.id);
                            setRuleDraft({ stage: rule.stage, requiredDocumentType: rule.requiredDocumentType, isMandatory: rule.isMandatory });
                          }}
                          className="rounded-md border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-300"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteRule(rule.id)}
                          className="rounded-md border border-danger/40 px-3 py-2 text-xs font-semibold text-danger"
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
        </div>
      )}

      {tab === 'submissions' && (
        <ProductsPage data={data} authUser={authUser} />
      )}
    </section>
  );
}

function AuditReportModal({ report, onClose }) {
  if (!report) return null;

  function renderMarkdown(text) {
    return text
      .split('\n')
      .map((line, i) => {
        if (line.startsWith('# ')) return <h1 key={i} className="text-xl font-bold text-ink mt-6 mb-2 font-display">{line.slice(2)}</h1>;
        if (line.startsWith('## ')) return <h2 key={i} className="text-lg font-semibold text-ink mt-5 mb-2 font-display border-b border-slate-800 pb-1">{line.slice(3)}</h2>;
        if (line.startsWith('### ')) return <h3 key={i} className="text-base font-semibold text-slate-200 mt-4 mb-1">{line.slice(4)}</h3>;
        if (line.startsWith('> ')) return <blockquote key={i} className="border-l-2 border-biotech/40 pl-3 italic text-slate-400 my-1 text-sm">{line.slice(2)}</blockquote>;
        if (line.startsWith('- ')) return <li key={i} className="ml-4 text-sm text-slate-300 list-disc leading-relaxed">{line.slice(2)}</li>;
        if (line.startsWith('|')) return <p key={i} className="text-xs font-mono text-slate-400 leading-relaxed">{line}</p>;
        if (line.startsWith('---')) return <hr key={i} className="border-slate-800 my-4" />;
        if (line.startsWith('*')) return <p key={i} className="text-[10px] text-slate-500 italic">{line.replace(/\*/g, '')}</p>;
        if (line.trim() === '') return <div key={i} className="h-2" />;
        return <p key={i} className="text-sm text-slate-300 leading-relaxed">{line}</p>;
      });
  }

  function downloadPdf() {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 15;
    const usableWidth = pageWidth - 2 * margin;
    let y = 20;

    function addText(text, size, style, color, maxWidth) {
      doc.setFontSize(size);
      doc.setFont('helvetica', style);
      doc.setTextColor(...color);
      const lines = doc.splitTextToSize(text, maxWidth || usableWidth);
      for (const line of lines) {
        if (y > 275) { doc.addPage(); y = 20; }
        doc.text(line, margin, y);
        y += size * 0.5;
      }
      y += 2;
    }

    // Header background banner
    doc.setFillColor(10, 15, 30);
    doc.rect(0, 0, pageWidth, 35, 'F');
    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(0, 212, 170);
    doc.text('BioTrack', margin, 15);
    doc.setFontSize(9);
    doc.setTextColor(150, 160, 175);
    doc.text('GMO Regulatory Compliance Audit Report', margin, 22);
    doc.text(`Generated: ${new Date(report.generatedAt).toLocaleString()}`, margin, 28);
    y = 42;

    // Product header
    addText(report.product?.name || 'Audit Report', 14, 'bold', [0, 0, 0]);
    addText(`Company: ${report.product?.company || 'N/A'}`, 10, 'normal', [80, 80, 80]);
    doc.setFillColor(0, 212, 170);
    doc.roundedRect(margin, y, 48, 9, 2, 2, 'F');
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(10, 15, 30);
    doc.text(`Score: ${report.complianceScore}%`, margin + 4, y + 6);
    y += 14;

    // Content
    const contentLines = report.content.split('\n');
    for (const line of contentLines) {
      if (line.startsWith('# ')) {
        y += 4;
        addText(line.slice(2), 14, 'bold', [0, 0, 0]);
      } else if (line.startsWith('## ')) {
        y += 3;
        addText(line.slice(3), 12, 'bold', [30, 30, 30]);
        doc.setDrawColor(200, 200, 200);
        doc.line(margin, y, pageWidth - margin, y);
        y += 3;
      } else if (line.startsWith('### ')) {
        y += 2;
        addText(line.slice(4), 11, 'bold', [50, 50, 50]);
      } else if (line.startsWith('- ')) {
        addText(`  • ${line.slice(2)}`, 9, 'normal', [60, 60, 60]);
      } else if (line.startsWith('> ')) {
        addText(`  "${line.slice(2)}"`, 9, 'italic', [100, 100, 100]);
      } else if (line.startsWith('|')) {
        addText(line, 8, 'normal', [80, 80, 80]);
      } else if (line.startsWith('---')) {
        doc.setDrawColor(200, 200, 200);
        doc.line(margin, y, pageWidth - margin, y);
        y += 4;
      } else if (line.trim()) {
        addText(line, 9, 'normal', [60, 60, 60]);
      } else {
        y += 2;
      }
    }

    // Page Numbers Footer
    const pageCount = doc.internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFontSize(7);
      doc.setTextColor(150, 150, 150);
      doc.text(`BioTrack Audit Report — Page ${i} of ${pageCount}`, margin, 290);
      doc.text(`Digital timestamp: ${new Date(report.generatedAt).toISOString()}`, margin, 294);
      doc.text(report.reportId || '', pageWidth - margin - 40, 290);
    }

    doc.save(`BioTrack_Audit_${report.product?.name?.replace(/\s+/g, '_') || 'Report'}.pdf`);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4" onClick={onClose}>
      <div className="relative max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-xl border border-slate-700 bg-panel shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-800 bg-panel/95 backdrop-blur px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-ink">Audit Report</h2>
            <p className="text-xs text-slate-500 mt-0.5">{report.product?.name} · Generated {new Date(report.generatedAt).toLocaleString()}</p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={downloadPdf} className="inline-flex h-9 items-center gap-2 rounded-md bg-biotech px-4 text-xs font-semibold text-night hover:opacity-90 transition">
              <Download size={14} /> Download as PDF
            </button>
            <button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-md border border-slate-700 text-slate-400 hover:text-slate-200">
              <X size={16} />
            </button>
          </div>
        </div>
        <div className="px-6 py-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-biotech/30 bg-biotech/10 px-3 py-1 text-xs font-semibold text-biotech mb-4">
            Compliance Score: {report.complianceScore}%
          </div>
          <div className="prose-custom text-slate-300 space-y-4">
            {renderMarkdown(report.content)}
          </div>
        </div>
      </div>
    </div>
  );
}

function ExpiryBanner({ product }) {
  const expiring = (product.documents || []).filter((doc) => {
    const expiry = doc.ocrExtractedData?.expiry_date;
    if (!expiry) return false;
    const parsed = new Date(expiry);
    if (isNaN(parsed.getTime())) return false;
    const now = new Date();
    const thirtyDays = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    return parsed <= thirtyDays && parsed >= now;
  });

  if (expiring.length === 0) return null;

  return (
    <div className="rounded-lg border border-orange-400/30 bg-orange-950/20 p-3 flex items-start gap-3">
      <AlertTriangle size={16} className="text-orange-400 mt-0.5 flex-shrink-0" />
      <div>
        <p className="text-xs font-semibold text-orange-300">Certificate Expiry Warning</p>
        <p className="text-[11px] text-slate-400 mt-0.5">
          {expiring.length} document(s) have certificates expiring within 30 days:
          {' '}{expiring.map((d) => formatType(d.documentType)).join(', ')}
        </p>
      </div>
    </div>
  );
}

function AddProductPage({ onAddProduct, authUser }) {
  const navigate = useNavigate();
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    setStatus('saving');
    setError('');
    const form = event.currentTarget;
    try {
      const product = await apiFetch('/api/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: authUser.companyId,
          productName: form.productName.value,
          cropType: form.cropType.value,
          gmoType: form.gmoType.value,
          description: form.description.value,
          intendedUse: form.intendedUse.value
        })
      });
      onAddProduct(product);
      navigate(`/products/${product.id}`);
    } catch (err) {
      setError(err.message || 'Failed to create product.');
      setStatus('idle');
    }
  }

  return (
    <section className="mt-5 max-w-3xl rounded-lg border border-slate-800 bg-panel p-5">
      <Link to="/products" className="mb-4 inline-flex items-center gap-2 text-sm text-slate-400">
        <ArrowLeft size={15} /> Back to products
      </Link>
      <h2 className="font-display text-lg font-semibold">Add GMO Product</h2>
      <form className="mt-5 grid gap-4 md:grid-cols-2" onSubmit={submit}>
        <Field label="Product Name"><input name="productName" className={inputClass()} required /></Field>
        <Field label="Crop Type">
          <select name="cropType" className={inputClass()}>{cropTypes.map((value) => <option key={value}>{value}</option>)}</select>
        </Field>
        <Field label="GMO Type">
          <select name="gmoType" className={inputClass()}>{gmoTypes.map((value) => <option key={value}>{value}</option>)}</select>
        </Field>
        <Field label="Intended Use">
          <select name="intendedUse" className={inputClass()}>{intendedUses.map((value) => <option key={value}>{value}</option>)}</select>
        </Field>
        <div className="md:col-span-2">
          <Field label="Description">
            <textarea name="description" className="min-h-28 w-full rounded-md border border-slate-700 bg-night p-3 text-sm text-ink outline-none focus:border-biotech" required />
          </Field>
        </div>
        {error && (
          <div className="md:col-span-2 rounded-md border border-danger/30 bg-danger/10 p-3 text-sm text-danger">
            {error}
          </div>
        )}
        <button disabled={status === 'saving'} className="h-10 rounded-md bg-biotech font-semibold text-night disabled:cursor-not-allowed disabled:opacity-60 md:col-span-2">
          {status === 'saving' ? 'Creating...' : 'Create draft product'}
        </button>
      </form>
    </section>
  );
}

function CircularProgress({ score }) {
  const radius = 38;
  const strokeWidth = 6;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (score / 100) * circumference;

  let strokeColor = 'stroke-danger'; // Red by default
  if (score >= 80) {
    strokeColor = 'stroke-biotech'; // Green
  } else if (score >= 50) {
    strokeColor = 'stroke-warning'; // Yellow
  }

  return (
    <div className="relative flex items-center gap-4 bg-night/50 p-4 rounded-lg border border-slate-800/80">
      <div className="relative h-20 w-20 flex-shrink-0">
        <svg className="h-full w-full -rotate-90">
          <circle
            cx="40"
            cy="40"
            r={radius}
            className="stroke-slate-800"
            strokeWidth={strokeWidth}
            fill="transparent"
          />
          <circle
            cx="40"
            cy="40"
            r={radius}
            className={classNames('transition-all duration-1000 ease-out', strokeColor)}
            strokeWidth={strokeWidth}
            fill="transparent"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
          />
        </svg>
        <div className="absolute inset-0 grid place-items-center font-mono text-base font-bold text-ink">
          {score}%
        </div>
      </div>
      <div>
        <p className="text-xs font-semibold text-slate-300 uppercase tracking-wider">Stage Compliance Rating</p>
        <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">Must complete all required stage documentation (100%) to proceed.</p>
      </div>
    </div>
  );
}

function ProductDetailPage({ data, authUser, onRefresh, onGenerateReport }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const product = data.products.find((item) => item.id === id);

  const user = authUser || (() => {
    const saved = localStorage.getItem('biotrack_demo_user');
    return saved ? JSON.parse(saved) : null;
  })();

  if (!product) {
    return <p className="mt-6 rounded-lg border border-slate-800 bg-panel p-4 text-slate-400">Product not found.</p>;
  }

  const [selectedPipelineStage, setSelectedPipelineStage] = useState(product.currentStage);
  const [aiStatus, setAiStatus] = useState('idle');
  const [aiAnalysis, setAiAnalysis] = useState(null);
  const [officerRemarks, setOfficerRemarks] = useState('');
  const [companyRemarks, setCompanyRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittingError, setSubmittingError] = useState('');
  const [reportStatus, setReportStatus] = useState('idle');

  const findings = product.compliance?.findings || [];
  const missingDocuments = product.compliance?.missingDocuments || [];
  const productLogs = data.auditLogs.filter((log) => log.productId === product.id);

  const selectedStageDetails = useMemo(() => {
    if (!selectedPipelineStage) return null;
    const approval = (product.approvals || []).find((a) => a.stage === selectedPipelineStage);
    if (approval) {
      return approval;
    }
    if (selectedPipelineStage === 'draft') {
      return {
        stage: 'draft',
        status: 'approved',
        officerId: 'System / Auto',
        remarks: 'Initial draft dossier registered.',
        actionedAt: product.updatedAt
      };
    }
    return null;
  }, [selectedPipelineStage, product.approvals, product.updatedAt]);

  const recommendationsText = useMemo(() => {
    if (product.complianceScore < 100) {
      const nextDoc = missingDocuments[0] || 'required evidence';
      return `Upload ${formatType(nextDoc)} to proceed to ${stageLabels[product.currentStage]} review.`;
    }
    if (product.currentStage === 'draft') {
      return 'Dossier is complete. Submit for RCGM review to start the certification process.';
    }
    if (product.overallStatus === 'changes_requested' || product.overallStatus === 'rejected') {
      return 'All required documents uploaded. Resubmit dossier for officer review.';
    }
    if (product.overallStatus === 'pending') {
      return 'Dossier is ready for review. Waiting for regulatory officer decision.';
    }
    if (product.currentStage === 'approved') {
      return 'This product has been fully certified and cleared for release.';
    }
    return 'Dossier is ready. Proceed to submit or wait for updates.';
  }, [product.complianceScore, product.currentStage, product.overallStatus, missingDocuments]);

  async function handleOfficerAction(status) {
    if (!user) return;
    setSubmitting(true);
    setSubmittingError('');
    try {
      const response = await fetch(`/api/approvals/${product.id}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          officerId: user.email,
          remarks: officerRemarks || `${stageLabels[product.currentStage]} actioned: ${status}`
        })
      });

      if (!response.ok) throw new Error('Failed to submit assessment');
      setOfficerRemarks('');
      if (onRefresh) onRefresh();
    } catch (err) {
      setSubmittingError(err.message || 'Failed to submit review.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCompanySubmit() {
    if (!user) return;
    setSubmitting(true);
    setSubmittingError('');
    try {
      const response = await fetch(`/api/products/${product.id}/submit-review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          remarks: companyRemarks || 'Dossier submitted for review.',
          userId: user.email
        })
      });

      if (!response.ok) throw new Error('Failed to submit review request');
      setCompanyRemarks('');
      if (onRefresh) onRefresh();
    } catch (err) {
      setSubmittingError(err.message || 'Failed to submit review.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAiAnalysis() {
    setAiStatus('loading');
    try {
      const response = await fetch(`/api/products/${product.id}/ai-analysis`, {
        method: 'POST'
      });
      if (!response.ok) throw new Error('AI analysis failed');
      const payload = await response.json();
      setAiAnalysis(payload);
      setAiStatus('success');
    } catch (err) {
      setAiStatus('error');
    }
  }

  async function handleGenerateReport() {
    setReportStatus('loading');
    setSubmittingError('');
    try {
      const response = await fetch(`/api/reports/${product.id}`, {
        method: 'POST'
      });
      if (!response.ok) throw new Error('Failed to generate audit report');
      const payload = await response.json();
      if (onGenerateReport) onGenerateReport(payload);
      setReportStatus('success');
    } catch (err) {
      setReportStatus('error');
      setSubmittingError(err.message || 'Failed to generate audit report.');
    }
  }

  const isOfficerStage = user?.role === 'officer' && 
    user.authority?.toLowerCase() === product.currentStage && 
    product.overallStatus === 'pending';

  const isCompanyDraftOrGapped = user?.role === 'company' && (
    (product.currentStage === 'draft') ||
    (product.overallStatus === 'changes_requested' || product.overallStatus === 'rejected')
  );

  return (
    <section className="mt-5 space-y-5">
      <Link to="/products" className="inline-flex items-center gap-2 text-sm text-slate-400">
        <ArrowLeft size={15} /> Back to products
      </Link>

      <ExpiryBanner product={product} />

      <div className="rounded-lg border border-slate-800 bg-panel p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="font-mono text-xs uppercase text-biotech">{product.cropType}</p>
            <h2 className="mt-1 font-display text-2xl font-semibold text-ink">{product.productName}</h2>
            <p className="mt-2 max-w-3xl text-sm text-slate-400">{product.description}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={reportStatus === 'loading'}
              onClick={handleGenerateReport}
              className="inline-flex h-10 items-center gap-2 rounded-md border border-biotech/40 bg-biotech/10 px-4 text-xs font-semibold text-biotech transition hover:bg-biotech/15 disabled:opacity-60"
            >
              {reportStatus === 'loading' ? <Loader2 className="animate-spin" size={14} /> : <FileText size={14} />}
              {reportStatus === 'loading' ? 'Generating...' : 'Generate Audit Report'}
            </button>
            <button
              type="button"
              onClick={() => navigate(`/products/${product.id}/report`)}
              className="inline-flex h-10 items-center gap-2 rounded-md border border-slate-700 px-4 text-xs font-semibold text-slate-300 transition hover:border-biotech/40"
            >
              <ChevronRight size={14} /> Report Page
            </button>
            <StatusBadge status={product.overallStatus} />
          </div>
        </div>
        <div className="mt-5 overflow-x-auto">
          <Pipeline 
            currentStage={product.currentStage} 
            approvals={product.approvals || []}
            selectedStage={selectedPipelineStage}
            onSelectStage={setSelectedPipelineStage}
            overallStatus={product.overallStatus}
          />
        </div>
        
        {selectedStageDetails && (
          <div className="mt-4 bg-night/80 border border-slate-800/80 rounded-lg p-4 font-sans text-xs flex flex-col gap-2 relative">
            <button 
              onClick={() => setSelectedPipelineStage(null)} 
              className="absolute top-3 right-3 text-slate-500 hover:text-slate-350"
            >
              × Close
            </button>
            <h3 className="font-display text-xs font-semibold text-biotech uppercase tracking-wider">
              {stageLabels[selectedPipelineStage]} Stage Status
            </h3>
            <div className="grid gap-4 md:grid-cols-3 mt-1 text-slate-300">
              <div>
                <span className="text-[9px] text-slate-500 uppercase block font-semibold">Reviewed By</span>
                <span className="font-mono">{selectedStageDetails.officerId || 'System / Auto-transition'}</span>
              </div>
              <div>
                <span className="text-[9px] text-slate-500 uppercase block font-semibold">Action Date</span>
                <span>
                  {selectedStageDetails.actionedAt 
                    ? new Date(selectedStageDetails.actionedAt).toLocaleString() 
                    : selectedStageDetails.timestamp
                      ? new Date(selectedStageDetails.timestamp).toLocaleString()
                      : 'Pending Review'}
                </span>
              </div>
              <div>
                <span className="text-[9px] text-slate-500 uppercase block font-semibold">Status</span>
                <span className={classNames('font-mono font-semibold uppercase', 
                  selectedStageDetails.status === 'approved' ? 'text-biotech' :
                  selectedStageDetails.status === 'rejected' ? 'text-danger' :
                  selectedStageDetails.status === 'changes_requested' ? 'text-warning' : 'text-sky-355'
                )}>
                  {selectedStageDetails.status || 'Pending'}
                </span>
              </div>
            </div>
            <div className="border-t border-slate-800/80 pt-2 mt-1">
              <span className="text-[9px] text-slate-500 uppercase block font-semibold">Remarks / Notes</span>
              <p className="mt-1 text-slate-400 italic font-sans leading-relaxed">
                "{selectedStageDetails.remarks || 'No remarks registered for this stage.'}"
              </p>
            </div>
          </div>
        )}
      </div>

      {isOfficerStage && (
        <div className="rounded-lg border border-warning/30 bg-warning/5 p-5 relative overflow-hidden">
          <div className="absolute inset-0 bg-[linear-gradient(rgba(245,158,11,0.02)_1px,transparent_1px),linear-gradient(90deg,rgba(245,158,11,0.02)_1px,transparent_1px)] bg-[size:20px_20px]" />
          <div className="relative">
            <h3 className="font-display text-sm font-semibold text-warning flex items-center gap-2">
              <ShieldCheck size={16} /> Regulatory Officer Assessment
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Review the uploaded dossier evidence. You can approve the stage, request changes, or reject the submission.
            </p>
            
            <div className="mt-4">
              <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Assessment Remarks</label>
              <textarea 
                className="w-full min-h-20 rounded-md border border-slate-700 bg-night p-3 text-xs text-ink outline-none focus:border-warning" 
                placeholder="Enter details on containment compliance, non-target risks, or missing certifications..."
                value={officerRemarks}
                onChange={(e) => setOfficerRemarks(e.target.value)}
              />
            </div>

            {submittingError && (
              <p className="text-xs text-danger mt-2">{submittingError}</p>
            )}

            <div className="mt-3 flex flex-wrap gap-2">
              <button 
                disabled={submitting}
                onClick={() => handleOfficerAction('approved')}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-biotech px-4 text-xs font-semibold text-night transition hover:opacity-90 disabled:opacity-55"
              >
                Approve Stage
              </button>
              <button 
                disabled={submitting}
                onClick={() => handleOfficerAction('changes_requested')}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-sky-500 px-4 text-xs font-semibold text-night transition hover:opacity-90 disabled:opacity-55"
              >
                Request Changes
              </button>
              <button 
                disabled={submitting}
                onClick={() => handleOfficerAction('rejected')}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-danger px-4 text-xs font-semibold text-night transition hover:opacity-90 disabled:opacity-55"
              >
                Reject Dossier
              </button>
            </div>
          </div>
        </div>
      )}

      {isCompanyDraftOrGapped && (
        <div className={classNames(
          'rounded-lg border p-5',
          product.currentStage === 'draft' ? 'border-biotech/30 bg-biotech/5' : 'border-sky-500/30 bg-sky-950/20'
        )}>
          <h3 className="font-display text-sm font-semibold text-ink flex items-center gap-2">
            {product.currentStage === 'draft' ? 'Submit Dossier for Review' : 'Resubmit Dossier for Review'}
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            {product.currentStage === 'draft' 
              ? 'All initial setup is complete. Click below to submit this dossier to the RCGM Review Committee.'
              : 'Please ensure you have addressed the reviewer\'s remarks (uploaded missing documents, co-signed forms, etc.) before resubmitting.'
            }
          </p>
          
          <div className="mt-4">
            <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Submission Notes (Optional)</label>
            <textarea 
              className="w-full min-h-16 rounded-md border border-slate-700 bg-night p-3 text-xs text-ink outline-none focus:border-biotech" 
              placeholder="Provide comments or references for the reviewer..."
              value={companyRemarks}
              onChange={(e) => setCompanyRemarks(e.target.value)}
            />
          </div>

          {submittingError && (
            <p className="text-xs text-danger mt-2">{submittingError}</p>
          )}

          <button 
            disabled={submitting || product.complianceScore < 100}
            onClick={handleCompanySubmit}
            className={classNames(
              'mt-3 inline-flex h-9 items-center gap-1.5 rounded-md px-4 text-xs font-semibold text-night disabled:opacity-40 disabled:cursor-not-allowed',
              product.currentStage === 'draft' ? 'bg-biotech' : 'bg-sky-400'
            )}
          >
            {product.currentStage === 'draft' ? 'Submit for RCGM Review' : 'Resubmit for Review'}
          </button>
          {product.complianceScore < 100 && (
            <p className="text-[10px] text-danger mt-1.5">
              * Note: You must resolve all active compliance gaps (Compliance Score = 100%) before submitting.
            </p>
          )}
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
        <div className="space-y-5">
          <InfoGrid product={product} />
          
          <Panel icon={FileSearch} title="Documents Tab">
            <div className="grid gap-3 md:grid-cols-2">
              {(product.documents || []).map((document) => (
                <DocumentCard key={document.id} document={document} />
              ))}
            </div>
            {user?.role === 'company' && (
              <Link to={`/products/${product.id}/documents`} className="mt-4 inline-flex h-10 items-center gap-2 rounded-md bg-biotech px-3 text-sm font-semibold text-night">
                <Upload size={15} /> Manage documents
              </Link>
            )}
          </Panel>
          
          <Panel icon={ShieldCheck} title="Compliance Tab">
            <div className="space-y-4">
              <CircularProgress score={product.complianceScore} />
              
              <div className="border-t border-slate-800/85 pt-4">
                <p className="text-xs font-semibold uppercase text-slate-500">Recommendation</p>
                <p className="mt-1 text-sm text-slate-200">{recommendationsText}</p>
              </div>

              {missingDocuments.length > 0 && (
                <div className="border-t border-slate-800/85 pt-4">
                  <p className="text-xs font-semibold uppercase text-slate-500 mb-2">Missing Stage Documents</p>
                  <div className="flex flex-wrap gap-2">
                    {missingDocuments.map((docType) => (
                      <span key={docType} className="inline-flex items-center gap-1 rounded bg-danger/10 border border-danger/30 px-2.5 py-1 text-xs font-medium text-danger capitalize">
                        <AlertTriangle size={12} /> {formatType(docType)}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              
              <div className="border-t border-slate-800/85 pt-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-semibold text-slate-200">AI Compliance Insight (Claude)</h4>
                    <p className="text-[10px] text-slate-500 mt-0.5">Run automated pre-audits against biosafety guidelines</p>
                  </div>
                  <button 
                    disabled={aiStatus === 'loading'}
                    onClick={handleAiAnalysis}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md bg-biotech px-2.5 text-[10px] font-semibold text-night disabled:opacity-60"
                  >
                    {aiStatus === 'loading' ? <Loader2 className="animate-spin" size={11} /> : <Activity size={11} />}
                    {aiStatus === 'loading' ? 'Analyzing...' : 'Get AI Analysis'}
                  </button>
                </div>
                
                {aiStatus === 'loading' && (
                  <div className="mt-3 text-xs text-biotech flex items-center gap-2 bg-biotech/5 p-3 rounded-md border border-biotech/20">
                    <Loader2 className="animate-spin" size={14} /> Evaluating documents and staging requirements against Indian biosafety standards...
                  </div>
                )}
                
                {aiStatus === 'error' && (
                  <div className="mt-3 text-xs text-danger bg-danger/5 p-3 rounded-md border border-danger/20">
                    Failed to retrieve AI analysis. Please check your connections.
                  </div>
                )}

                {aiStatus === 'success' && aiAnalysis && (
                  <div className="mt-3 space-y-3 bg-night/80 rounded-md border border-slate-800 p-4 text-xs font-sans">
                    <div>
                      <p className="font-semibold text-slate-400 uppercase tracking-wider text-[9px]">Reviewer Expectations</p>
                      <p className="mt-1 text-slate-300 leading-relaxed font-sans">{aiAnalysis.reviewExpectations}</p>
                    </div>
                    
                    {aiAnalysis.riskFlags?.length > 0 && (
                      <div>
                        <p className="font-semibold text-slate-400 uppercase tracking-wider text-[9px]">Risk Flags</p>
                        <div className="mt-1.5 space-y-1">
                          {aiAnalysis.riskFlags.map((flag, idx) => (
                            <div key={idx} className={classNames(
                              'p-2 rounded border flex items-start gap-1.5 text-[11px]',
                              flag.severity === 'high' ? 'bg-danger/5 border-danger/20 text-danger' :
                              flag.severity === 'medium' ? 'bg-warning/5 border-warning/20 text-warning' :
                              'bg-slate-800/50 border-slate-700/80 text-slate-400'
                            )}>
                              <AlertTriangle size={12} className="mt-0.5 flex-shrink-0" />
                              <span><strong className="capitalize">[{flag.severity}]:</strong> {flag.message}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {aiAnalysis.suggestions?.length > 0 && (
                      <div>
                        <p className="font-semibold text-slate-400 uppercase tracking-wider text-[9px]">Actionable Suggestions</p>
                        <ul className="mt-1 list-disc list-inside space-y-1 text-slate-300 leading-relaxed font-sans">
                          {aiAnalysis.suggestions.map((suggestion, idx) => (
                            <li key={idx} className="font-sans">{suggestion}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </Panel>
        </div>
        
        <Panel icon={History} title="Audit History Tab">
          <div className="space-y-3">
            {productLogs.length === 0 ? <p className="text-sm text-slate-400">No audit activity yet.</p> : productLogs.map((log) => (
              <div key={log.id} className="rounded-md border border-slate-800 bg-night p-3">
                <div className="flex items-center justify-between">
                  <p className="font-mono text-xs uppercase text-biotech">{formatType(log.action)}</p>
                  <span className="text-[10px] text-slate-500 font-mono">{log.performedBy?.split('@')[0] || log.performedBy}</span>
                </div>
                <p className="mt-1 text-xs text-slate-400">{new Date(log.timestamp).toLocaleString()}</p>
                {log.metadata?.remarks && (
                  <p className="mt-1.5 text-xs text-slate-500 italic font-sans leading-relaxed">"{log.metadata.remarks}"</p>
                )}
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </section>
  );
}

function ProductReportPage({ data, onGenerateReport }) {
  const { id } = useParams();
  const product = data.products.find((item) => item.id === id);
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!product) return;
    let cancelled = false;

    async function generate() {
      setStatus('loading');
      setError('');
      try {
        const response = await fetch(`/api/reports/${product.id}`, {
          method: 'POST'
        });
        if (!response.ok) throw new Error('Failed to generate audit report');
        const payload = await response.json();
        if (!cancelled) {
          onGenerateReport(payload);
          setStatus('success');
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Failed to generate audit report.');
          setStatus('error');
        }
      }
    }

    generate();
    return () => {
      cancelled = true;
    };
  }, [product, onGenerateReport]);

  if (!product) {
    return <p className="mt-6 rounded-lg border border-slate-800 bg-panel p-4 text-slate-400">Product not found.</p>;
  }

  return (
    <section className="mt-5 space-y-5">
      <Link to={`/products/${product.id}`} className="inline-flex items-center gap-2 text-sm text-slate-400">
        <ArrowLeft size={15} /> Back to product detail
      </Link>
      <div className="rounded-lg border border-slate-800 bg-panel p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="font-mono text-xs uppercase text-biotech">Audit Report</p>
            <h2 className="mt-1 font-display text-xl font-semibold text-ink">{product.productName}</h2>
            <p className="mt-1 text-sm text-slate-400">{product.company?.name} · Compliance score {product.complianceScore}%</p>
          </div>
          <button
            type="button"
            disabled={status === 'loading'}
            onClick={() => {
              setStatus('loading');
              setError('');
              fetch(`/api/reports/${product.id}`, { method: 'POST' })
                .then((response) => {
                  if (!response.ok) throw new Error('Failed to generate audit report');
                  return response.json();
                })
                .then((payload) => {
                  onGenerateReport(payload);
                  setStatus('success');
                })
                .catch((err) => {
                  setError(err.message || 'Failed to generate audit report.');
                  setStatus('error');
                });
            }}
            className="inline-flex h-10 items-center gap-2 rounded-md bg-biotech px-4 text-xs font-semibold text-night transition hover:opacity-90 disabled:opacity-60"
          >
            {status === 'loading' ? <Loader2 className="animate-spin" size={14} /> : <FileText size={14} />}
            Generate Audit Report
          </button>
        </div>
        {status === 'loading' && (
          <div className="mt-5 rounded-md border border-biotech/20 bg-biotech/5 p-4 text-sm text-biotech">
            Generating formal audit report from product data, documents, OCR, stage history, and compliance findings...
          </div>
        )}
        {status === 'success' && (
          <div className="mt-5 rounded-md border border-biotech/20 bg-biotech/5 p-4 text-sm text-slate-300">
            Report generated. The audit report modal is open with PDF download available.
          </div>
        )}
        {status === 'error' && (
          <div className="mt-5 rounded-md border border-danger/30 bg-danger/5 p-4 text-sm text-danger">
            {error}
          </div>
        )}
      </div>
    </section>
  );
}

function InfoGrid({ product }) {
  return (
    <div className="grid gap-3 md:grid-cols-3">
      <div className="rounded-lg border border-slate-800 bg-panel p-4">
        <p className="text-xs text-slate-500">Company</p>
        <p className="mt-1 text-sm font-semibold">{product.company?.name}</p>
      </div>
      <div className="rounded-lg border border-slate-800 bg-panel p-4">
        <p className="text-xs text-slate-500">Intended Use</p>
        <p className="mt-1 text-sm font-semibold">{product.intendedUse}</p>
      </div>
      <div className="rounded-lg border border-slate-800 bg-panel p-4">
        <p className="text-xs text-slate-500">Compliance Score</p>
        <p className="mt-1 font-mono text-lg text-biotech">{product.complianceScore}%</p>
      </div>
    </div>
  );
}

function Panel({ icon: Icon, title, children }) {
  return (
    <div className="rounded-lg border border-slate-800 bg-panel p-4">
      <div className="mb-3 flex items-center gap-2">
        <Icon size={17} className="text-biotech" />
        <h3 className="font-display text-sm font-semibold">{title}</h3>
      </div>
      {children}
    </div>
  );
}

function DocumentCard({ document }) {
  const extractedData = document.ocrExtractedData || {};
  const hasData = Object.keys(extractedData).length > 0;

  return (
    <div className="rounded-md border border-slate-800 bg-night p-4 hover:border-slate-700 transition h-full flex flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-slate-800/60 pb-3">
        <span className="text-sm font-semibold text-slate-200 capitalize">{formatType(document.documentType)}</span>
        <span className="rounded bg-slate-800/50 px-2 py-0.5 font-mono text-[10px] text-slate-400">v{document.version}</span>
      </div>
      
      <div className="mt-3 flex-grow">
        <p className="text-[11px] font-semibold uppercase text-slate-500 mb-2">Extracted Data</p>
        {!hasData ? (
          <p className="text-xs text-slate-500 italic">No data extracted.</p>
        ) : (
          <div className="space-y-2">
            {Object.entries(extractedData).map(([key, value]) => (
              <div key={key} className="flex flex-col gap-0.5">
                <span className="text-[10px] text-slate-500 capitalize">{key.replaceAll('_', ' ')}</span>
                <span className="text-xs text-slate-300 font-mono break-words">{value === null ? '—' : String(value)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      
      <div className="mt-4 pt-3 border-t border-slate-800/60">
        <p className="text-[10px] text-slate-500">Uploaded on {new Date(document.uploadedAt).toLocaleDateString()}</p>
      </div>
    </div>
  );
}

function DocumentsPage({ data, onAddDocument, authUser }) {
  const { id } = useParams();
  const product = data.products.find((item) => item.id === id);
  const [selectedDocument, setSelectedDocument] = useState(null);
  const [ocrStatus, setOcrStatus] = useState('idle');
  const [ocrError, setOcrError] = useState('');
  const [pendingDocument, setPendingDocument] = useState(null);
  const [extractedFields, setExtractedFields] = useState(emptyOcrFields);

  if (!product) {
    return <p className="mt-6 rounded-lg border border-slate-800 bg-panel p-4 text-slate-400">Product not found.</p>;
  }

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const file = form.file.files[0];
    if (!file) {
      setOcrError('Choose a PDF or image before extraction.');
      return;
    }

    setOcrError('');
    setOcrStatus('extracting');
    const previewUrl = URL.createObjectURL(file);
    const extractionPayload = new FormData();
    extractionPayload.append('file', file);
    extractionPayload.append('productId', product.id);
    extractionPayload.append('documentType', form.documentType.value);

    try {
      const payload = await apiFetch('/api/ocr/extract', {
        method: 'POST',
        body: extractionPayload
      });
      const nextFields = { ...emptyOcrFields, ...payload.extractedData };

      setExtractedFields(nextFields);
      setPendingDocument({
        productId: product.id,
        documentType: form.documentType.value,
        fileUrl: previewUrl,
        fileName: file.name,
        fileType: file.type,
        uploadedBy: authUser.email,
        provider: payload.provider
      });
      setOcrStatus('review');
    } catch (error) {
      setOcrError(
        error.message
          ? `OCR extraction failed: ${error.message}`
          : 'OCR extraction failed. Check that the backend is running on port 8090 and the file is a PDF or image.'
      );
      setOcrStatus('idle');
    }
  }

  function saveExtractedDocument() {
    if (!pendingDocument) return;
    const document = {
      id: `doc_local_${Date.now()}`,
      productId: pendingDocument.productId,
      documentType: pendingDocument.documentType,
      fileUrl: pendingDocument.fileUrl,
      fileName: pendingDocument.fileName,
      fileType: pendingDocument.fileType,
      version: (product.documents || []).filter((item) => item.documentType === pendingDocument.documentType).length + 1,
      uploadedAt: new Date().toISOString(),
      uploadedBy: pendingDocument.uploadedBy,
      ocrStatus: 'confirmed',
      ocrProvider: pendingDocument.provider,
      ocrExtractedData: extractedFields
    };
    onAddDocument(product.id, document);
    setSelectedDocument(document);
    setPendingDocument(null);
    setExtractedFields(emptyOcrFields);
    setOcrStatus('idle');
  }

  return (
    <section className="mt-5 space-y-5">
      <Link to={`/products/${product.id}`} className="inline-flex items-center gap-2 text-sm text-slate-400">
        <ArrowLeft size={15} /> Back to product detail
      </Link>
      <div className="rounded-lg border border-slate-800 bg-panel p-5">
        <h2 className="font-display text-xl font-semibold">Documents for {product.productName}</h2>
        <p className="mt-1 text-sm text-slate-500">Upload certificates and reports, then review extracted verification data.</p>

        <form className="mt-5 grid gap-4 lg:grid-cols-[220px_1fr_auto]" onSubmit={submit}>
          <select name="documentType" className={inputClass()}>
            {documentTypes.map((type) => <option key={type} value={type}>{formatType(type)}</option>)}
          </select>
          <input name="file" type="file" accept="application/pdf,image/*" className="h-10 w-full rounded-md border border-slate-700 bg-night px-3 py-2 text-sm text-slate-300" />
          <button disabled={ocrStatus === 'extracting'} className="flex h-10 items-center justify-center gap-2 rounded-md bg-biotech px-4 text-sm font-semibold text-night disabled:cursor-not-allowed disabled:opacity-60">
            {ocrStatus === 'extracting' ? <Loader2 className="animate-spin" size={15} /> : <Upload size={15} />}
            {ocrStatus === 'extracting' ? 'Extracting...' : 'Extract data'}
          </button>
        </form>
        {ocrStatus === 'extracting' && (
          <div className="mt-4 flex items-center gap-2 rounded-md border border-biotech/30 bg-biotech/10 p-3 text-sm text-biotech">
            <Loader2 className="animate-spin" size={16} /> Extracting data with AI...
          </div>
        )}
        {ocrError && (
          <div className="mt-4 rounded-md border border-danger/30 bg-danger/10 p-3 text-sm text-danger">
            {ocrError}
          </div>
        )}
      </div>

      {pendingDocument && (
        <div className="grid gap-5 xl:grid-cols-[1fr_520px]">
          <Panel icon={FileSearch} title="PDF/Image Preview">
            <DocumentPreview document={pendingDocument} />
          </Panel>
          <Panel icon={ShieldCheck} title="Extracted Fields">
            <div className="space-y-3">
              {Object.entries(ocrFieldLabels).map(([key, label]) => (
                <EditableOcrField
                  key={key}
                  label={label}
                  value={extractedFields[key]}
                  onChange={(value) => setExtractedFields((current) => ({ ...current, [key]: value || null }))}
                />
              ))}
            </div>
            <button onClick={saveExtractedDocument} className="mt-4 h-10 w-full rounded-md bg-biotech px-4 text-sm font-semibold text-night">
              Save confirmed metadata
            </button>
          </Panel>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[1fr_420px]">
        <div className="grid gap-3 md:grid-cols-2">
          {(product.documents || []).map((document) => (
            <button key={document.id} onClick={() => setSelectedDocument(document)} className="text-left">
              <DocumentCard document={document} />
            </button>
          ))}
        </div>
        <Panel icon={FileSearch} title="Document Preview">
          {selectedDocument ? (
            <div>
              <p className="text-sm font-semibold capitalize">{formatType(selectedDocument.documentType)}</p>
              <DocumentPreview document={selectedDocument} />
              <pre className="mt-3 overflow-auto rounded-md bg-night p-3 font-mono text-xs text-slate-400">
                {JSON.stringify(selectedDocument.ocrExtractedData, null, 2)}
              </pre>
              <button className="mt-3 flex h-9 items-center gap-2 rounded-md border border-slate-700 px-3 text-sm text-slate-200">
                <Download size={15} /> Preview certificate data
              </button>
            </div>
          ) : (
            <p className="text-sm text-slate-400">Select a document to preview extracted data.</p>
          )}
        </Panel>
      </div>
    </section>
  );
}

function EditableOcrField({ label, value, onChange }) {
  const found = value !== null && value !== undefined && value !== '';

  return (
    <label className="grid gap-2 rounded-md border border-slate-800 bg-night p-3 md:grid-cols-[24px_170px_1fr] md:items-center">
      <span className={classNames('grid h-6 w-6 place-items-center rounded-full border', found ? 'border-biotech/40 text-biotech' : 'border-slate-700 text-slate-500')}>
        {found ? <Check size={14} /> : <Minus size={14} />}
      </span>
      <span className="text-xs font-semibold uppercase text-slate-500">{label}</span>
      <input
        className="h-9 w-full rounded-md border border-slate-700 bg-panel px-3 font-mono text-xs text-ink outline-none focus:border-biotech"
        value={value || ''}
        placeholder="Not found"
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

function DocumentPreview({ document }) {
  const isImage = document.fileType?.startsWith('image/');
  const isPdf = document.fileType === 'application/pdf' || document.fileName?.toLowerCase().endsWith('.pdf');

  if (isImage) {
    return <img src={document.fileUrl} alt={document.fileName || 'Uploaded document'} className="mt-3 h-72 w-full rounded-md border border-slate-800 object-contain" />;
  }

  if (isPdf && document.fileUrl?.startsWith('blob:')) {
    return <iframe title={document.fileName || 'PDF preview'} src={document.fileUrl} className="mt-3 h-72 w-full rounded-md border border-slate-800 bg-night" />;
  }

  return (
    <div className="mt-3 grid h-72 place-items-center rounded-md border border-dashed border-slate-700 bg-night text-center text-sm text-slate-500">
      <div>
        <p>{document.fileName || 'Stored document preview'}</p>
        <p className="mt-1 text-xs">Inline rendering appears after a fresh browser upload.</p>
      </div>
    </div>
  );
}

export default function App() {
  const [data, setData] = useState(fallbackData);
  const [authUser, setAuthUser] = useState(() => {
    const saved = localStorage.getItem('biotrack_demo_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [notifications, setNotifications] = useState([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [reportModal, setReportModal] = useState(null);

  useEffect(() => {
    apiFetch('/api/bootstrap')
      .then((payload) => {
        setData(payload);
        if (payload.notifications) setNotifications(payload.notifications);
      })
      .catch(() => setData(fallbackData));
  }, []);

  function refresh() {
    apiFetch('/api/bootstrap')
      .then((payload) => {
        setData(payload);
        if (payload.notifications) setNotifications(payload.notifications);
      })
      .catch(() => {});
  }

  function login(user) {
    setAuthUser(user);
    localStorage.setItem('biotrack_demo_user', JSON.stringify(user));
  }

  function logout() {
    setAuthUser(null);
    localStorage.removeItem('biotrack_demo_user');
  }

  function addProduct(product) {
    setData((current) => ({ ...current, products: [product, ...current.products] }));
  }

  function addDocument(productId, document) {
    setData((current) => ({
      ...current,
      products: current.products.map((product) =>
        product.id === productId
          ? { ...product, documents: [document, ...(product.documents || [])] }
          : product
      )
    }));
  }

  return (
    <Router>
      <Routes>
        <Route path="/login" element={authUser ? <Navigate to="/dashboard" /> : <LoginPage onLogin={login} />} />
        <Route path="/register" element={authUser ? <Navigate to="/dashboard" /> : <RegisterPage onLogin={login} />} />
        <Route path="/unauthorized" element={<UnauthorizedPage />} />
        <Route path="/" element={<Navigate to={authUser ? '/dashboard' : '/login'} replace />} />
        <Route
          path="/*"
          element={
            <ProtectedRoute authUser={authUser}>
              <AppShell
                authUser={authUser}
                onLogout={logout}
                notifications={notifications}
                showNotifications={showNotifications}
                onToggleNotifications={() => setShowNotifications((s) => !s)}
                data={data}
                onMarkAllRead={() => {
                  const targetUser = authUser.role === 'company'
                    ? 'usr_company_1'
                    : authUser.role === 'officer'
                      ? (authUser.authority === 'RCGM' ? 'usr_rcgm_1' : 'usr_geac_1')
                      : 'usr_admin_1';
                  fetch('/api/notifications/read-all', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ userId: targetUser })
                  }).then(() => {
                    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
                  });
                }}
              >
                <Routes>
                  <Route path="/dashboard" element={<CombinedDashboardPage data={data} authUser={authUser} />} />
                  <Route path="/products" element={<ProductsPage data={data} authUser={authUser} />} />
                  <Route
                    path="/admin"
                    element={
                      <ProtectedRoute authUser={authUser} allowedRoles={['admin']}>
                        <AdminPanelPage data={data} authUser={authUser} onRefresh={refresh} />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/products/add"
                    element={
                      <ProtectedRoute authUser={authUser} allowedRoles={['company']}>
                        <AddProductPage onAddProduct={addProduct} authUser={authUser} />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/products/:id"
                    element={
                      <ProductDetailPage
                        data={data}
                        authUser={authUser}
                        onRefresh={refresh}
                        onGenerateReport={setReportModal}
                      />
                    }
                  />
                  <Route
                    path="/products/:id/report"
                    element={
                      <ProductReportPage
                        data={data}
                        onGenerateReport={setReportModal}
                      />
                    }
                  />
                  <Route
                    path="/products/:id/documents"
                    element={
                      <DocumentsPage
                        data={data}
                        onAddDocument={addDocument}
                        authUser={authUser}
                      />
                    }
                  />
                  <Route
                    path="/officer/dashboard"
                    element={
                      <ProtectedRoute authUser={authUser} allowedRoles={['officer']}>
                        <OfficerDashboardPage data={data} authUser={authUser} onRefresh={refresh} />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/officer/review/:id"
                    element={
                      <ProtectedRoute authUser={authUser} allowedRoles={['officer']}>
                        <OfficerReviewPage data={data} authUser={authUser} onRefresh={refresh} />
                      </ProtectedRoute>
                    }
                  />
                </Routes>
              </AppShell>
            </ProtectedRoute>
          }
        />
      </Routes>
      {reportModal && (
        <AuditReportModal report={reportModal} onClose={() => setReportModal(null)} />
      )}
    </Router>
  );
}
