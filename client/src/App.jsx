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
  Users
} from 'lucide-react';
import {
  Link,
  Navigate,
  NavLink,
  Route,
  BrowserRouter as Router,
  Routes,
  useNavigate,
  useParams
} from 'react-router-dom';
import {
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
  YAxis
} from 'recharts';

const fallbackData = {
  users: [],
  companies: [],
  products: [],
  complianceRules: [],
  auditLogs: []
};

const stageLabels = {
  draft: 'Draft',
  rcgm: 'RCGM',
  geac: 'GEAC',
  fssai: 'FSSAI',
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

function Pipeline({ currentStage, approvals = [] }) {
  const currentIndex = Object.keys(stageLabels).indexOf(currentStage);

  return (
    <div className="relative overflow-hidden rounded-lg border border-slate-700/70 bg-panel/85 p-5 shadow-glow">
      <div className="absolute inset-0 bg-[linear-gradient(rgba(0,212,170,0.06)_1px,transparent_1px),linear-gradient(90deg,rgba(0,212,170,0.05)_1px,transparent_1px)] bg-[size:26px_26px]" />
      <div className="relative flex min-w-[680px] items-center justify-between">
        {Object.entries(stageLabels).map(([stage, label], index) => {
          const approval = approvals.find((item) => item.stage === stage);
          const isActive = stage === currentStage;
          const isComplete = index < currentIndex || approval?.status === 'approved';

          return (
            <div key={stage} className="flex flex-1 items-center">
              <div className="flex flex-col items-center gap-2">
                <div
                  className={classNames(
                    'grid h-12 w-12 place-items-center rounded-full border font-mono text-sm transition',
                    isActive && 'border-biotech bg-biotech/15 text-biotech shadow-glow',
                    isComplete && !isActive && 'border-biotech/60 bg-biotech/10 text-biotech',
                    !isActive && !isComplete && 'border-slate-600 bg-night text-slate-500'
                  )}
                >
                  {isComplete ? <Check size={18} /> : index + 1}
                </div>
                <span className={classNames('font-display text-xs uppercase', isActive ? 'text-biotech' : 'text-slate-400')}>
                  {label}
                </span>
              </div>
              {index < Object.keys(stageLabels).length - 1 && (
                <div className={classNames('mx-3 h-px flex-1', index < currentIndex ? 'bg-biotech shadow-glow' : 'bg-slate-700')} />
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

function AppShell({ children, authUser, onLogout }) {
  return (
    <main className="min-h-screen bg-night text-ink">
      <div className="mx-auto max-w-[1500px] px-4 py-5 lg:px-6">
        <header className="flex flex-col gap-4 border-b border-slate-800 pb-5 lg:flex-row lg:items-center lg:justify-between">
          <Link to="/dashboard" className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-lg border border-biotech/40 bg-biotech/10 text-biotech shadow-glow">
              <FlaskConical size={20} />
            </div>
            <div>
              <h1 className="font-display text-2xl font-semibold tracking-normal">BioTrack</h1>
              <p className="text-sm text-slate-500">GMO verification and compliance portal</p>
            </div>
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <NavLink to="/dashboard" className={({ isActive }) => navClass(isActive)}>
              <LayoutDashboard size={15} /> Dashboard
            </NavLink>
            <NavLink to="/products" className={({ isActive }) => navClass(isActive)}>
              <ClipboardCheck size={15} /> Products
            </NavLink>
            <span className="rounded-full border border-biotech/40 bg-biotech/10 px-3 py-2 text-xs font-semibold uppercase text-biotech">
              {authUser.role}{authUser.authority ? ` / ${authUser.authority}` : ''}
            </span>
            <button onClick={onLogout} className="flex h-10 items-center gap-2 rounded-md border border-slate-700 bg-panel px-3 text-sm text-slate-300">
              <LogOut size={15} /> Logout
            </button>
          </div>
        </header>
        {children}
      </div>
    </main>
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

function DashboardPage({ data, authUser }) {
  const products = useVisibleProducts(data, authUser);
  const approved = products.filter((product) => product.overallStatus === 'approved').length;
  const pending = products.filter((product) => product.overallStatus === 'pending').length;
  const rejected = products.filter((product) => product.overallStatus === 'rejected').length;
  const averageCompliance = products.length
    ? Math.round(products.reduce((sum, product) => sum + product.complianceScore, 0) / products.length)
    : 0;

  const stageData = Object.entries(stageLabels).map(([stage, label]) => ({
    stage: label,
    count: products.filter((product) => product.currentStage === stage).length
  }));
  const timeline = products.map((product, index) => ({
    date: new Date(product.updatedAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
    submissions: index + 1
  }));

  return (
    <>
      <section className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <MetricCard icon={ClipboardCheck} label="Total Products Submitted" value={products.length} detail={authUser.role} />
        <MetricCard icon={ShieldCheck} label="Approved Products" value={approved} detail="Cleared" />
        <MetricCard icon={Activity} label="Pending Products" value={pending} detail="Queue" />
        <MetricCard icon={AlertTriangle} label="Rejected Products" value={rejected} detail="Blocked" />
        <MetricCard icon={BarChart3} label="Average Compliance" value={`${averageCompliance}%`} detail="Score" />
      </section>

      <section className="mt-5 grid gap-4 lg:grid-cols-[1fr_360px]">
        <div className="rounded-lg border border-slate-800 bg-panel p-4">
          <h2 className="font-display text-base font-semibold">Products by Stage</h2>
          <MeasuredChart>
            {({ width, height }) => (
              <BarChart data={stageData} width={width} height={height}>
                <CartesianGrid stroke="#243044" vertical={false} />
                <XAxis dataKey="stage" stroke="#64748b" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="count" fill="#00d4aa" radius={[4, 4, 0, 0]} />
              </BarChart>
            )}
          </MeasuredChart>
        </div>
        <div className="rounded-lg border border-slate-800 bg-panel p-4">
          <h2 className="font-display text-base font-semibold">Compliance Donut</h2>
          <MeasuredChart>
            {({ width, height }) => (
              <PieChart width={width} height={height}>
                <Pie data={[{ name: 'Score', value: averageCompliance }, { name: 'Gap', value: 100 - averageCompliance }]} dataKey="value" innerRadius={58} outerRadius={86}>
                  <Cell fill="#00d4aa" />
                  <Cell fill="#263247" />
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
              </PieChart>
            )}
          </MeasuredChart>
        </div>
      </section>

      <section className="mt-5 rounded-lg border border-slate-800 bg-panel p-4">
        <h2 className="font-display text-base font-semibold">Submissions Over Time</h2>
        <MeasuredChart height={210}>
          {({ width, height }) => (
            <LineChart data={timeline} width={width} height={height}>
              <CartesianGrid stroke="#243044" vertical={false} />
              <XAxis dataKey="date" stroke="#64748b" fontSize={11} />
              <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} />
              <Tooltip contentStyle={tooltipStyle} />
              <Line type="monotone" dataKey="submissions" stroke="#00d4aa" strokeWidth={2} dot={{ fill: '#00d4aa' }} />
            </LineChart>
          )}
        </MeasuredChart>
      </section>
    </>
  );
}

const tooltipStyle = { background: '#111827', border: '1px solid #334155', color: '#e2e8f0' };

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
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [stage, setStage] = useState('all');
  const [crop, setCrop] = useState('all');

  const filtered = products.filter((product) => {
    const matchesSearch = product.productName.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = status === 'all' || product.overallStatus === status;
    const matchesStage = stage === 'all' || product.currentStage === stage;
    const matchesCrop = crop === 'all' || product.cropType === crop;
    return matchesSearch && matchesStatus && matchesStage && matchesCrop;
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

      <div className="grid gap-3 border-b border-slate-800 p-4 lg:grid-cols-[1fr_160px_160px_160px]">
        <div className="relative">
          <Search className="absolute left-3 top-3 text-slate-500" size={15} />
          <input className={`${inputClass()} pl-9`} placeholder="Search by product name" value={search} onChange={(event) => setSearch(event.target.value)} />
        </div>
        <select className={inputClass()} value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="all">All status</option>
          <option value="draft">Draft</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="changes_requested">Changes requested</option>
        </select>
        <select className={inputClass()} value={stage} onChange={(event) => setStage(event.target.value)}>
          <option value="all">All stages</option>
          {Object.entries(stageLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <select className={inputClass()} value={crop} onChange={(event) => setCrop(event.target.value)}>
          <option value="all">All crops</option>
          {cropTypes.map((value) => <option key={value} value={value}>{value}</option>)}
        </select>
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
          </tbody>
        </table>
      </div>
    </section>
  );
}

function AddProductPage({ onAddProduct, authUser }) {
  const navigate = useNavigate();

  function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const product = {
      id: `prd_local_${Date.now()}`,
      companyId: authUser.companyId,
      productName: form.productName.value,
      cropType: form.cropType.value,
      gmoType: form.gmoType.value,
      description: form.description.value,
      intendedUse: form.intendedUse.value,
      currentStage: 'draft',
      overallStatus: 'draft',
      complianceScore: 0,
      updatedAt: new Date().toISOString(),
      company: { name: 'Navankur BioSystems' },
      documents: [],
      approvals: [{ id: `app_local_${Date.now()}`, productId: 'local', stage: 'draft', status: 'pending', remarks: 'Draft product created.' }],
      compliance: { findings: [], missingDocuments: [] }
    };
    onAddProduct(product);
    navigate(`/products/${product.id}`);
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
        <button className="h-10 rounded-md bg-biotech font-semibold text-night md:col-span-2">Create draft product</button>
      </form>
    </section>
  );
}

function ProductDetailPage({ data }) {
  const { id } = useParams();
  const product = data.products.find((item) => item.id === id);

  if (!product) {
    return <p className="mt-6 rounded-lg border border-slate-800 bg-panel p-4 text-slate-400">Product not found.</p>;
  }

  const findings = product.compliance?.findings || [];
  const productLogs = data.auditLogs.filter((log) => log.productId === product.id);

  return (
    <section className="mt-5 space-y-5">
      <Link to="/products" className="inline-flex items-center gap-2 text-sm text-slate-400">
        <ArrowLeft size={15} /> Back to products
      </Link>
      <div className="rounded-lg border border-slate-800 bg-panel p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="font-mono text-xs uppercase text-biotech">{product.cropType}</p>
            <h2 className="mt-1 font-display text-2xl font-semibold">{product.productName}</h2>
            <p className="mt-2 max-w-3xl text-sm text-slate-400">{product.description}</p>
          </div>
          <StatusBadge status={product.overallStatus} />
        </div>
        <div className="mt-5 overflow-x-auto">
          <Pipeline currentStage={product.currentStage} approvals={product.approvals || []} />
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
        <div className="space-y-5">
          <InfoGrid product={product} />
          <Panel icon={FileSearch} title="Documents Tab">
            <div className="grid gap-3 md:grid-cols-2">
              {(product.documents || []).map((document) => (
                <DocumentCard key={document.id} document={document} />
              ))}
            </div>
            <Link to={`/products/${product.id}/documents`} className="mt-4 inline-flex h-10 items-center gap-2 rounded-md bg-biotech px-3 text-sm font-semibold text-night">
              <Upload size={15} /> Manage documents
            </Link>
          </Panel>
          <Panel icon={ShieldCheck} title="Compliance Tab">
            {findings.length === 0 ? (
              <p className="text-sm text-slate-400">No active compliance gaps detected.</p>
            ) : findings.map((finding) => (
              <div key={finding.message} className="mb-2 rounded-md border border-warning/25 bg-warning/10 p-3 text-sm text-slate-200">
                {finding.message}
              </div>
            ))}
          </Panel>
        </div>
        <Panel icon={History} title="Audit History Tab">
          <div className="space-y-3">
            {productLogs.length === 0 ? <p className="text-sm text-slate-400">No audit activity yet.</p> : productLogs.map((log) => (
              <div key={log.id} className="rounded-md border border-slate-800 bg-night p-3">
                <p className="font-mono text-xs uppercase text-biotech">{formatType(log.action)}</p>
                <p className="mt-1 text-sm text-slate-400">{new Date(log.timestamp).toLocaleString()}</p>
              </div>
            ))}
          </div>
        </Panel>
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
  return (
    <div className="rounded-md border border-slate-800 bg-night p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold capitalize">{formatType(document.documentType)}</span>
        <span className="font-mono text-xs text-slate-500">v{document.version}</span>
      </div>
      <p className="mt-2 text-xs text-slate-500">{new Date(document.uploadedAt).toLocaleDateString()}</p>
      <pre className="mt-2 max-h-32 overflow-auto whitespace-pre-wrap font-mono text-xs leading-relaxed text-slate-400">
        {JSON.stringify(document.ocrExtractedData, null, 2)}
      </pre>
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
      const response = await fetch('/api/ocr/extract', {
        method: 'POST',
        body: extractionPayload
      });

      if (!response.ok) throw new Error('OCR extraction failed');
      const payload = await response.json();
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
      setOcrError(error.message || 'OCR extraction failed');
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

  useEffect(() => {
    fetch('/api/bootstrap')
      .then((response) => response.json())
      .then((payload) => setData(payload))
      .catch(() => setData(fallbackData));
  }, []);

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
              <AppShell authUser={authUser} onLogout={logout}>
                <Routes>
                  <Route path="/dashboard" element={<DashboardPage data={data} authUser={authUser} />} />
                  <Route path="/products" element={<ProductsPage data={data} authUser={authUser} />} />
                  <Route
                    path="/products/add"
                    element={
                      <ProtectedRoute authUser={authUser} allowedRoles={['company']}>
                        <AddProductPage onAddProduct={addProduct} authUser={authUser} />
                      </ProtectedRoute>
                    }
                  />
                  <Route path="/products/:id" element={<ProductDetailPage data={data} />} />
                  <Route path="/products/:id/documents" element={<DocumentsPage data={data} onAddDocument={addDocument} authUser={authUser} />} />
                </Routes>
              </AppShell>
            </ProtectedRoute>
          }
        />
      </Routes>
    </Router>
  );
}
