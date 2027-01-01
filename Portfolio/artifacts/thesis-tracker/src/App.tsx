import { createContext, useContext, useEffect, useMemo, useRef, useState, type ButtonHTMLAttributes, type FormEvent, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { ClerkProvider, SignIn, SignUp, useAuth, useUser, useClerk } from '@clerk/react';
import { shadcn } from '@clerk/themes';
import {
  ArrowRight, BookOpen, Check, ChevronDown,
  CircleHelp, Clock3, ExternalLink, FileText, Filter, Gauge, Globe2, History,
  Layers3, LoaderCircle, LockKeyhole, LogOut, Menu, MoreHorizontal, Plus, Search,
  Shield, ShieldAlert, TrendingUp, Users, X, Trash2, PencilLine, Server,
} from 'lucide-react';
import {
  Route, Router as WouterRouter, Switch, Link, Redirect, useLocation, useParams,
} from 'wouter';
import {
  getGetCurrentUserQueryKey, getGetDashboardQueryKey, getGetThesisQueryKey,
  getListThesisPermissionsQueryKey, getListThesesQueryKey,
  getListUsersQueryKey, getListCollaboratorsQueryKey, useAddResearch, useCreateAssumption, useCreateRisk,
  useDeleteAssumption, useDeleteRisk, useGetCurrentUser, useCloseAccount,
  useGetDashboard, useGetThesis, useHealthCheck, useGrantThesisPermission,
  useListCollaborators, useListThesisPermissions, useListTheses, useListUsers,
  useExitDemoAccess, useRevokeThesisPermission, useSwitchDemoRole, useUpdateAssumption, useUpdateRisk,
  useUpdateThesis, useUpdateUserRole, useUpdateUserWorkspaceAccess,
} from '@workspace/api-client-react';
import type { AccessLevel, Role, ThesisStatus, WorkspaceAccessStatus } from '@workspace/api-client-react';
import NotFound from '@/pages/not-found';
import { parseResearchUrl, researchUrlError } from '@workspace/api-zod/research-url';
import { ResearchSourceLink } from '@/components/research-source-link';
import { pulse, tickerOf, personLabel } from '@/components/ticker';
import { lazy, Suspense } from 'react';
const MarketHistoryChart=lazy(()=>import('@/components/market-history-chart').then(m=>({default:m.MarketHistoryChart})));
import { MarketPulse } from '@/components/market-pulse';
import { NewThesisModal } from '@/components/new-thesis-modal';
import { ResearchPermissionNote } from '@/components/research-permission-note';
import { ErrorBoundary } from '@/components/error-boundary';
import { ClassroomDemoReset } from '@/components/classroom-demo-reset';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';

const queryClient = new QueryClient();
const fixedDemoIds = new Set(['demo-investor', 'demo-analyst', 'demo-admin']);
const managementDemoIds = new Set(['demo-management-jordan', 'demo-management-avery']);
const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');
const demoAccessHintKey = 'thesis-tracker-demo-access';
function setDemoAccessHint(active: boolean) {
  try {
    if (active) window.localStorage.setItem(demoAccessHintKey, 'active');
    else window.localStorage.removeItem(demoAccessHintKey);
  } catch {
    // The API's signed cookie remains the source of truth if browser storage is unavailable.
  }
}
function hasDemoAccessHint() {
  try {
    return window.localStorage.getItem(demoAccessHintKey) === 'active';
  } catch {
    return false;
  }
}
function openFreshDemoDashboard(demoPersona: boolean) {
  setDemoAccessHint(demoPersona);
  // A new document prevents mounted query observers retaining the previous persona's data.
  window.location.assign(`${basePath}/dashboard`);
}
function useDemoAccessEnabled() {
  const health = useHealthCheck({ query: { retry: false, staleTime: 0, refetchInterval: 15_000 } });
  return health.data?.demoAccessEnabled === true;
}
const clerkPubKey = (window as Window & {ttKey?: string}).ttKey;
const demoDocument = hasDemoAccessHint() && !/^\/(?:sign-in|sign-up)(?:\/|$)/.test(window.location.pathname);
if (clerkPubKey && !demoDocument) (window as any).ttAccounts=true;
const AccountContext = createContext({signedIn:false, profileName:"", logout:(_url:string)=>{}});
function useDisplayName(profile?: {displayName?:string|null;demoPersona?:boolean}){
  const {profileName}=useContext(AccountContext);
  return [profile?.demoPersona ? '' : profileName, profile?.displayName]
    .map(value=>value?.trim()).find(value=>value && !/^user_/i.test(value) && !value.includes('@')) || '';
}
function AccountUnavailable({signup=false}:{signup?:boolean}) {
 return <section className="demo-access"><h2>{signup?'Create your workspace':'Welcome back'}</h2><p>Account access needs the Clerk test keys. Run Configure.cmd to enable it. The three demo roles are available above.</p></section>
}
const clerkProxyUrl = undefined;
function stripBase(path: string) {
  return basePath && path.startsWith(basePath) ? path.slice(basePath.length) || '/' : path;
}


const clerkAppearance = {
  theme: shadcn,
  cssLayerName: 'clerk',
  options: {
    logoPlacement: 'inside' as const,
    logoLinkUrl: basePath || '/',
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
  },
  variables: {
    colorPrimary: '#294b3f', colorForeground: '#26372f', colorMutedForeground: '#68756e',
    colorDanger: '#a84b3d', colorBackground: '#fbf9f3', colorInput: '#f6f3eb',
    colorInputForeground: '#26372f', colorNeutral: '#26372f', fontFamily: 'DM Sans',
    borderRadius: '0.7rem',
  },
  elements: {
    rootBox: 'w-full flex justify-center',
    cardBox: 'bg-[#fbf9f3] rounded-2xl w-[440px] max-w-full overflow-hidden border border-[#e4dfd3]',
    card: '!shadow-none !border-0 !bg-transparent !rounded-none',
    footer: '!shadow-none !border-0 !bg-transparent !rounded-none',
    headerTitle: 'text-[#26372f] font-semibold tracking-tight',
    headerSubtitle: 'text-[#68756e]',
    socialButtonsBlockButtonText: 'text-[#26372f] font-medium',
    formFieldLabel: 'text-[#34473e] font-medium',
    footerActionLink: 'text-[#294b3f] font-semibold',
    footerActionText: 'text-[#68756e]',
    dividerText: 'text-[#68756e]',
    identityPreviewEditButton: 'text-[#294b3f]',
    formFieldSuccessText: 'text-[#294b3f]',
    alertText: 'text-[#963d32]',
    logoBox: 'mb-2',
    logoImage: 'max-h-10',
    socialButtonsBlockButton: 'border-[#ded8ca] bg-[#fbf9f3] hover:bg-[#f3f0e8]',
    formButtonPrimary: 'bg-[#294b3f] hover:bg-[#203c32] text-[#fbf9f3]',
    formFieldInput: 'bg-[#f6f3eb] border-[#ded8ca] text-[#26372f]',
    footerAction: 'border-t border-[#e4dfd3]',
    dividerLine: 'bg-[#e4dfd3]',
    alert: 'border-[#e8c8c1] bg-[#fbefec]',
    otpCodeFieldInput: 'bg-[#f6f3eb] border-[#ded8ca] text-[#26372f]',
    formFieldRow: 'mb-4',
    main: 'text-[#26372f]',
  },
};

type Status = ThesisStatus | 'all';
const roleLabels: Record<Role, string> = {
  individual_investor: 'Individual Investor',
  investment_analyst: 'Investment Analyst',
  system_administrator: 'System Administrator',
};
const statusLabel: Record<string, string> = {
  active: 'Active', under_review: 'Under Review', archived: 'Archived',
};
const fmtDate = (date?: string) => date ? new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(date)) : '—';
const initials = (name = 'Researcher') => name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();

function Brand({ inverse = false }: { inverse?: boolean }) {
  return <Link href="/" className={`brand ${inverse ? 'brand-inverse' : ''}`} data-testid="link-brand">
    <span className="brand-mark"><span /></span><span>thesis<span className="brand-light"> / tracker</span></span>
  </Link>;
}
function Btn({ children, className = '', variant = 'primary', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'quiet' | 'outline' | 'danger' }) {
  return <button className={`btn btn-${variant} ${className}`} {...props}>{children}</button>;
}
function StatusPill({ status }: { status: string }) {
  return <span className={`status-pill status-${status}`}>{statusLabel[status] ?? status.replaceAll('_', ' ')}</span>;
}
function LoadingBlock({ rows = 4 }: { rows?: number }) {
  return <div className="skeleton-stack" aria-label="Loading">
    {Array.from({ length: rows }, (_, i) => <div className={`skeleton-line skeleton-${i % 3}`} key={i} />)}
  </div>;
}
function ErrorState({ retry }: { retry: () => void }) {
  return <div className="empty-state"><ShieldAlert size={24} /><h3>Couldn’t load this workspace</h3><p>Check your connection and try again.</p><Btn variant="outline" onClick={retry} data-testid="button-retry">Try again</Btn></div>;
}
function PageTitle({ eyebrow, title, subtitle, action }: { eyebrow: string; title: string; subtitle?: string; action?: ReactNode }) {
  return <div className="page-title">
    <div><div className="eyebrow">{eyebrow}</div><h1 className="font-display">{title}</h1>{subtitle && <p>{subtitle}</p>}</div>{action}
  </div>;
}
function Shell({ children, active }: { children: ReactNode; active: string }) {
  const demoEnabled = useDemoAccessEnabled();
  const userQuery = useGetCurrentUser();
  const health = useHealthCheck();
  const [mobileOpen, setMobileOpen] = useState(false);
  const client = useQueryClient();
  const {signedIn:isSignedIn,logout}=useContext(AccountContext);
  const sidebarName=useDisplayName(userQuery.data) || 'Account';
  const roleSwitch = useSwitchDemoRole({ mutation: { onSuccess: (profile) => {
    openFreshDemoDashboard(profile.demoPersona);
  } } });
  const exitDemoAccess = useExitDemoAccess();

  const closeAccount = useCloseAccount();
  const requestAccountClosure = () => {
    const confirmed = window.confirm(
      'Close this account? Your access will end immediately, and account-linked records will be removed after the one-year retention period.',
    );
    if (!confirmed) return;
    closeAccount.mutate(undefined, {
      onSuccess: () => { logout(basePath || '/'); },
      onError: () => window.alert(
        'The account could not be closed. The final active system administrator must transfer the role before closing their account.',
      ),
    });
  };
  const requestSignOut = () => {
    const finish = (returnToSignIn = false) => {
      setDemoAccessHint(false);
      client.clear();
      if (isSignedIn) {
        logout(returnToSignIn ? `${basePath}/sign-in` : basePath || '/');
      } else {
        window.location.assign(`${basePath}${returnToSignIn ? '/sign-in' : '/'}`);
      }
    };
    if (!userQuery.data?.demoPersona) {
      finish();
      return;
    }
    exitDemoAccess.mutate(undefined, {
      onSuccess: () => finish(true),
      onError: () => window.alert('Demo access could not be ended. Please try again.'),
    });
  };
  const help = useRef<HTMLDialogElement>(null);
  const user = userQuery.data;
  const role = user?.role;
  const nav = role === 'system_administrator'
    ? [{ href: '/dashboard', label: 'Overview', icon: Gauge, key: 'dashboard' }, { href: '/admin/users', label: 'People & access', icon: Shield, key: 'admin' }]
    : role === 'investment_analyst'
      ? [{ href: '/dashboard', label: 'Overview', icon: Gauge, key: 'dashboard' }, { href: '/theses', label: 'Shared theses', icon: BookOpen, key: 'theses' }, { href: '/research', label: 'Research', icon: Globe2, key: 'research' }]
      : [{ href: '/dashboard', label: 'Overview', icon: Gauge, key: 'dashboard' }, { href: '/theses', label: 'Thesis Library', icon: BookOpen, key: 'theses' }, { href: '/research', label: 'Research', icon: Globe2, key: 'research' }];
  return <div className="app-frame">
    <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
      <div className="sidebar-top"><Brand inverse /><button className="icon-btn mobile-close" onClick={() => setMobileOpen(false)} aria-label="Close menu" data-testid="button-close-menu"><X size={18} /></button></div>
      <div className="workspace-caption">RESEARCH WORKSPACE</div>
      <nav className="side-nav" aria-label="Main navigation">
        {nav.map((item) => <Link href={item.href} key={item.key} className={`nav-link ${active === item.key ? 'nav-active' : ''}`} onClick={() => setMobileOpen(false)} data-testid={`link-nav-${item.key}`}><item.icon size={17} strokeWidth={1.8} /><span>{item.label}</span>{active === item.key && <i />}</Link>)}
      </nav>
      <div className="sidebar-bottom">
        <div className="privacy-note"><LockKeyhole size={15} /><div><b>{user?.demoPersona ? 'Demo' : 'Private by default'}</b><span>{user?.demoPersona ? 'Use sample data only.' : 'Your research stays yours.'}</span></div></div>
        <div className="user-card">
          <div className="avatar">{initials(sidebarName)}</div>
          <div className="user-meta"><strong>{userQuery.isLoading ? 'Loading profile' : sidebarName}</strong><small>{user ? roleLabels[user.role] : 'Secure workspace'}</small></div>
          {user && !user.demoPersona && <button className="icon-btn user-menu" onClick={requestAccountClosure} disabled={closeAccount.isPending} aria-label="Close account" title="Close account" data-testid="button-close-account"><Trash2 size={15} /></button>}
          <button className="icon-btn user-menu" onClick={requestSignOut} disabled={demoEnabled && exitDemoAccess.isPending} aria-label="Sign out" title="Sign out" data-testid="button-sign-out"><LogOut size={16} /></button>
        </div>
        {demoEnabled && user?.demoMode && <div className="demo-switch">
          <span>SWITCH DEMO ROLE</span>
          <select aria-label="Switch demo role" data-testid="select-demo-role" value={user.demoPersona ? user.role : 'account'} disabled={roleSwitch.isPending} onChange={(event) => roleSwitch.mutate({ data: { role: event.target.value === 'account' ? null : event.target.value as Role } })}>
             {isSignedIn && <option value="account">Signed-in account</option>}
            <option value="individual_investor">Individual Investor</option>
            <option value="investment_analyst">Investment Analyst</option>
            <option value="system_administrator">System Administrator</option>
          </select>
        </div>}
      </div>
    </aside>
    {mobileOpen && <button className="scrim" aria-label="Close navigation" onClick={() => setMobileOpen(false)} data-testid="button-dismiss-menu" />}
    <main className="main-column">
      <header className="topbar">
        <button className="icon-btn mobile-menu" onClick={() => setMobileOpen(true)} aria-label="Open navigation" data-testid="button-open-menu"><Menu size={20} /></button>
        <div className="crumb"><span>Thesis Tracker</span><span className="crumb-slash">/</span><b>{active === 'admin' ? 'People & access' : active === 'theses' ? (role === 'investment_analyst' ? 'Shared theses' : 'Thesis Library') : active === 'research' ? 'Research' : active === 'detail' ? 'Investment Thesis' : 'Overview'}</b></div>
        <div className="topbar-right"><span className="secure-indicator"><LockKeyhole size={13} /> {user?.demoPersona ? 'Demo workspace' : 'Access-controlled workspace'}</span><span className="api-health" data-testid="status-api-health"><i className={health.data?.status === 'ok' ? 'health-online' : 'health-pending'} />{health.data?.status === 'ok' ? 'API connected' : health.isError ? 'API unavailable' : 'Checking connection'}</span><button type="button" onClick={() => help.current?.showModal()} aria-haspopup="dialog" className="help-button" title="Research workspace help" aria-label="Help" data-testid="button-help"><CircleHelp size={18} /></button></div>
      </header>
      <dialog ref={help} className="desk-help" aria-labelledby="desk-help-title">
        <div className="eyebrow">{role ? roleLabels[role] : 'Thesis Tracker'}</div>
        <h2 className="font-display" id="desk-help-title">Workspace guide</h2>
        {role === 'system_administrator' ? <p>Open People &amp; access to find an account, change its role or update workspace access. Fixed demo accounts cannot be changed.</p>
          : role === 'investment_analyst' ? <p>Open Shared theses. View lets you read a thesis. Contribute also lets you add research evidence. The owner controls the investment case and sharing.</p>
          : <p>Open the Thesis Library to create or revisit a thesis. Record assumptions and risks, attach research, then use Manage access to share it.</p>}
        {role && role !== 'system_administrator' && <p>Select a thesis in Research to jump to its sources.</p>}
        {user?.demoPersona && <p>Use the sidebar to switch roles. Demo edits expire after 20 minutes. Use fictional information only.</p>}
        <form method="dialog"><button className="btn btn-primary">Close</button></form>
      </dialog>
      <div className="content-wrap page-enter">{children}</div>
      <footer className="app-footer"><span>THESIS TRACKER</span><span>Reason well. Revisit often.</span><span>{user?.demoPersona ? 'Demo workspace' : 'Private research workspace'}</span></footer>
    </main>
  </div>;
}

function LandingPage() {
  return <div className="landing-page">
    <header className="landing-nav"><Brand /><nav><a href="#method" data-testid="link-method-anchor">How it works</a><a href="#principles" data-testid="link-principles-anchor">Principles</a><a href="#research-record" data-testid="link-research-record-anchor">Research Record</a></nav><div className="landing-actions"><Link href="/sign-in" className="nav-signin" data-testid="link-landing-signin">Sign in</Link><Link href="/sign-up" className="btn btn-primary" data-testid="link-landing-signup">Create your workspace <ArrowRight size={15} /></Link></div></header>
    <section className="hero">
      <div className="hero-copy">
        <div className="eyebrow"><span className="eyebrow-dot" /> A considered place for investment thinking</div>
        <h1 className="font-display">Good decisions<br />leave a <em>paper trail.</em></h1>
        <p>Keep the reasoning behind every position close at hand. Track what you believe, what could change your mind, and the evidence that matters.</p>
        <div className="hero-actions"><Link href="/sign-up" className="btn btn-primary" data-testid="link-hero-create">Create your workspace <ArrowRight size={16} /></Link><Link href="/sign-in" className="text-link" data-testid="link-hero-signin">Already have an account <ArrowRight size={14} /></Link></div>
        <div className="hero-assurance"><LockKeyhole size={14} /> Your theses are private until you choose to share.</div>
      </div>
      <div className="hero-art" aria-label="Illustration of an investment thesis review">
        <div className="art-grid" />
        <div className="art-index">INVESTMENT THESIS <span>№ 024</span></div>
        <div className="thesis-preview">
          <div className="preview-top"><span className="ticker">MSFT</span><span className="preview-status"><span /> ACTIVE THESIS</span></div>
          <h2>Microsoft’s AI advantage compounds through infrastructure and distribution</h2>
          <p>“Distribution compounds when new capabilities strengthen the ecosystem customers already use.”</p>
          <div className="preview-rule" />
          <div className="preview-meta"><span>INVESTMENT THESIS</span><span>REVISITED 21 JUL 2026</span></div>
          <div className="preview-metrics"><div><b>03</b><small>assumptions</small></div><div><b>03</b><small>open risks</small></div><div><b>02</b><small>research sources</small></div></div>
        </div>
        <div className="orbit-stamp">REVIEW<br />&amp;<br />REVISE</div>
        <div className="art-foot"><span>01 / 04</span><span>EVIDENCE • RISKS • REVISIONS</span></div>
      </div>
    </section>
    <div className="landing-ticker"><span>MAKE THE THESIS EXPLICIT</span><span className="ticker-line" /><span>SEPARATE FACT FROM BELIEF</span><span className="ticker-line" /><span>RETURN TO WHAT CHANGED</span></div>
    <section className="principles-section" id="principles">
      <div className="section-intro"><div className="principles-copy"><div className="eyebrow">THE INVESTMENT THESIS</div><h2 className="font-display">A thesis should evolve<br /><em>with the evidence.</em></h2><p>Keep the reasoning, risks, research, and revisions connected.</p></div></div>
      <div className="principles-grid">
        <article><span className="principle-num">01</span><FileText size={21} /><h3>Write down the why</h3><p>Capture the reasoning behind an investment while it is clear. A thesis that can be revisited is more useful than a hunch that fades.</p></article>
        <article><span className="principle-num">02</span><Layers3 size={21} /><h3>Make uncertainty visible</h3><p>Record assumptions and risks beside the case. Keep the conditions that would change your mind in plain sight.</p></article>
        <article><span className="principle-num">03</span><History size={21} /><h3>Keep the record intact</h3><p>Research develops over time. Evidence, revisions, and collaborators become part of the reasoning—not a trail lost in old tabs.</p></article>
      </div>
    </section>
    <section className="method-section" id="method"><div className="method-copy"><div className="eyebrow">The working rhythm</div><h2 className="font-display">Think. Test.<br /><em>Return.</em></h2><p>Thesis Tracker is built for the quiet, ongoing work of investing. No feed to keep up with. No score to chase. Just a durable record of what you know, what you think, and what you still need to learn.</p><p>Evidence, revisions, and collaborators stay in the record. You decide who can View or Contribute.</p><Link href="/sign-up" className="text-link" data-testid="link-method-signup">Create your workspace <ArrowRight size={15} /></Link></div><div className="method-board"><div className="board-label">A THESIS, IN FOUR PARTS</div>{[['01','Reasoning','The core case in your own words'],['02','Assumptions','What needs to be true'],['03','Risks','Where the case may break'],['04','Research Evidence','What you have observed']].map(([n, title, copy]) => <div className="board-row" key={n}><span>{n}</span><div><b>{title}</b><small>{copy}</small></div></div>)}</div></section>
    <section className="closing-section" id="research-record"><span className="closing-mark">“</span><div className="eyebrow">THE RESEARCH RECORD</div><h2 className="font-display">Good research leaves a record.</h2><p>Revisit what changed. Keep the reasoning intact.</p><Link href="/demo" className="btn btn-primary" data-testid="link-closing-demo">Try the demo <ArrowRight size={15} /></Link></section>
    <footer className="landing-footer"><Brand /><span>Independent research deserves a lasting record.</span><span>© 2026 Thesis Tracker</span></footer>
  </div>;
}

function HomeRedirect() {
  const demoEnabled = useDemoAccessEnabled();
  const demoProfile = useGetCurrentUser({
    query: {
      queryKey: getGetCurrentUserQueryKey(),
      enabled: demoEnabled && hasDemoAccessHint(),
      retry: false,
    },
  });
  useEffect(() => {
    if (demoProfile.isError) {setDemoAccessHint(false); if(demoDocument) window.location.replace("/sign-in");}
  }, [demoProfile.isError]);
  const account=useContext(AccountContext);
  return account.signedIn || (demoEnabled && demoProfile.data?.demoPersona) ? <Redirect to="/dashboard" /> : <LandingPage />;
}
function DemoAccessPanel() {
  const demoEnabled = useDemoAccessEnabled();
  const [error, setError] = useState('');
  const access = useSwitchDemoRole();
  const options: { role: Role; label: string; testId: string }[] = [
    { role: 'individual_investor', label: 'Continue as Individual Investor', testId: 'button-demo-access-investor' },
    { role: 'investment_analyst', label: 'Continue as Investment Analyst', testId: 'button-demo-access-analyst' },
    { role: 'system_administrator', label: 'Continue as System Administrator', testId: 'button-demo-access-admin' },
  ];
  const continueAs = (role: Role) => {
    setError('');
    access.mutate({ data: { role } }, {
      onSuccess: (profile) => {
        openFreshDemoDashboard(profile.demoPersona);
      },
      onError: () => setError('Demo access is unavailable. Refresh the page and try again.'),
    });
  };
  if (!demoEnabled) return null;
  return <section className="demo-access" aria-labelledby="demo-access-title" data-testid="section-demo-access">
    <div className="demo-access-heading">
      <div><span>INTERACTIVE DEMO</span><h2 id="demo-access-title">Choose a role</h2></div>
      <Users size={17} aria-hidden="true" />
    </div>
    <p>Explore sample data without an account. Demo edits stay in this browser session for up to 20 minutes. Please use fictional information only.</p>
    <div className="demo-access-buttons">
      {options.map((option) => <button key={option.role} type="button" className="demo-access-button" data-testid={option.testId} onClick={() => continueAs(option.role)} disabled={access.isPending}>
        <span>{option.label}</span>{access.isPending && access.variables?.data.role === option.role ? <LoaderCircle size={15} className="spin" /> : <ArrowRight size={15} />}
      </button>)}
    </div>
    {error && <p className="demo-access-error" role="alert" data-testid="status-demo-access-error">{error}</p>}
  </section>;
}
function AccountLogin(){return <SignInPage />;}
function DemoPage(){return <SignInPage demoOnly />;}
function SignInPage({demoOnly=false}:{demoOnly?:boolean}={}) {
  return <div className="auth-page">
    <div className="auth-aside"><Brand inverse /><div><span>AN INVESTOR’S<br />WORKING JOURNAL</span><h1 className="font-display">Keep your<br />reasoning<br /><em>in reach.</em></h1><p>A private place to document the work behind your decisions.</p></div><small>THESIS TRACKER · RESEARCH, REVISITED</small></div>
    <div className="auth-main">
      <Link href="/" className="auth-back" data-testid="link-auth-home">← Back to overview</Link>
      <div className="auth-content">
        <DemoAccessPanel />
        {!demoOnly && (clerkPubKey ? <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} /> : <AccountUnavailable />)}
      </div>
    </div>
  </div>;
}
function SignUpPage() { return <div className="auth-page"><div className="auth-aside"><Brand inverse /><div><span>A MORE THOUGHTFUL PRACTICE</span><h1 className="font-display">Invest with<br /><em>intention.</em></h1><p>Every lasting thesis begins with a clear account of why.</p></div><small>THESIS TRACKER · RESEARCH, REVISITED</small></div><div className="auth-main"><Link href="/" className="auth-back" data-testid="link-auth-home">← Back to overview</Link><div className="auth-content"><DemoAccessPanel />{clerkPubKey ? <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} /> : <AccountUnavailable signup />}</div></div></div>; }

function DashboardPage() {
  const user = useGetCurrentUser();
  if (user.isLoading) return <Shell active="dashboard"><LoadingBlock rows={7} /></Shell>;
  if (user.isError || !user.data) return <Shell active="dashboard"><ErrorState retry={() => user.refetch()} /></Shell>;
  if (user.data.role === 'system_administrator') return <AdminDashboard />;
  return <ResearchDashboard role={user.data.role} />;
}

function countLabel(count: number, noun: string) {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

function ResearchDashboard({ role }: { role: Role }) {
  const summary = useGetDashboard();
  const thesisQuery = useListTheses();
  const user = useGetCurrentUser();
  const theses = thesisQuery.data ?? [];
  const featured = [...theses].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)).slice(0, 3);
  const greetingName=useDisplayName(user.data);
  const hour = new Date().getHours();
  const isAnalyst = role === 'investment_analyst';
  const canCreateThesis = role === 'individual_investor';
  const metrics = summary.data ? [
    [isAnalyst ? 'Shared theses' : 'All theses', isAnalyst ? theses.length : summary.data.totalTheses, BookOpen, isAnalyst ? 'Theses available to you' : 'A record of your thinking'],
    ['Active', isAnalyst ? theses.filter((thesis) => thesis.status === 'active').length : summary.data.activeTheses, TrendingUp, isAnalyst ? 'Active shared theses' : 'Currently in your portfolio'],
    ['Under Review', summary.data.underReviewTheses, Clock3, isAnalyst ? 'Shared theses under review' : 'Worth another look'],
    [isAnalyst ? 'Research Evidence' : 'Shared by you', isAnalyst ? theses.reduce((sum, thesis) => sum + thesis.researchCount, 0) : summary.data.sharedByYou, Users, isAnalyst ? 'Evidence across shared theses' : 'Theses shared with collaborators'],
  ] as const : [];
  return <Shell active="dashboard"><PageTitle eyebrow={isAnalyst ? 'COLLABORATIVE RESEARCH DESK' : 'YOUR RESEARCH DESK'} title={isAnalyst ? 'Shared thinking, in view.' : `Good ${hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'}${greetingName ? `, ${greetingName.split(/\s+/)[0]}` : ''}.`} subtitle={isAnalyst ? 'Review shared theses and contribute research where permitted.' : 'A clear view of what you believe—and what deserves another look.'} action={canCreateThesis ? <Link href="/theses?new=1" className="btn btn-primary" data-testid="link-create-thesis"><Plus size={16} /> New Thesis</Link> : undefined} />
    {(summary.isLoading || thesisQuery.isLoading) ? <LoadingBlock rows={7} /> : summary.isError ? <ErrorState retry={() => summary.refetch()} /> : <>
      <section className="metric-grid">{metrics.map(([label, value, Icon, hint]) => <div className="metric-card" key={label}><div className="metric-top"><span>{label}</span><Icon size={16} /></div><b className="metric-value font-data">{value}</b><small>{hint}</small></div>)}</section>
      <section className="dashboard-columns">
        <div className="desk-stack">
        <div className="panel recent-panel"><div className="panel-heading"><div><div className="eyebrow">{isAnalyst ? 'SHARED RESEARCH' : 'PICK UP THE THREAD'}</div><h2 className="font-display">Recently updated</h2></div><Link href="/theses" className="text-link" data-testid="link-dashboard-theses">{isAnalyst ? 'Shared theses' : 'Thesis Library'} <ArrowRight size={14} /></Link></div>
          {featured.length ? <div className="thesis-list">{featured.map((thesis) => <Link href={`/theses/${thesis.id}`} className="thesis-row" key={thesis.id} data-testid={`card-thesis-${thesis.id}`}><div className="thesis-icon">{thesis.investmentName.slice(0, 1)}</div><div className="thesis-row-content"><div className="thesis-title-line"><b>{thesis.title}</b><StatusPill status={thesis.status} />{isAnalyst && <span className={`access-badge access-${thesis.accessLevel}`}>{thesis.accessLevel?.toUpperCase()}</span>}</div><span>{thesis.investmentName} <span className="middot">·</span> Updated {fmtDate(thesis.updatedAt)}</span><small>{isAnalyst ? `Shared by ${personLabel(thesis.ownerName)}` : thesis.reasoning}</small></div><ArrowRight size={16} className="row-arrow" /></Link>)}</div> : <EmptyTheses canCreate={canCreateThesis} />}
        </div>
          {isAnalyst ? <div className="activity-panel"><div className="eyebrow">COLLABORATION</div><h2 className="font-display">How to contribute</h2><p className="quiet-copy">Look for Contribute to add research evidence. View gives you read-only access to the thesis and its history.</p><Link href="/research" className="text-link" data-testid="link-dashboard-research">Open Research <ArrowRight size={14} /></Link></div> : <div className="activity-panel"><div className="eyebrow">THE RESEARCH LOG</div><h2 className="font-display">Recent activity</h2>{summary.data?.recentActivity?.length ? <div className="activity-list">{summary.data.recentActivity.slice(0, 5).map((activity) => <Link href={`/theses/${activity.thesisId}`} key={activity.id} className="activity-row" data-testid={`activity-${activity.id}`}><span className="activity-mark"><History size={14} /></span><span><b>{personLabel(activity.actorName,user.data?.id,greetingName)}</b> {activity.summary}<small>{activity.thesisTitle} <i>·</i> {fmtDate(activity.occurredAt)}</small></span></Link>)}</div> : <p className="quiet-copy">Your revisions and research additions will appear here.</p>}</div>}
        </div>
        <div className="right-rail"><MarketPulse entries={pulse(theses,!!user.data?.demoPersona)} /></div>
      </section>
    </>}
  </Shell>;
}

function AdminDashboard() {
  const users = useListUsers();
  const health = useHealthCheck();
  const current = useGetCurrentUser();
  const userList = users.data ?? [];
  const metrics = [
    ['Users', userList.length, Users],
    ['Individual Investors', userList.filter((person) => person.role === 'individual_investor').length, BookOpen],
    ['Investment Analysts', userList.filter((person) => person.role === 'investment_analyst').length, TrendingUp],
    ['System Administrators', userList.filter((person) => person.role === 'system_administrator').length, Shield],
  ] as const;
  const joinedRecently = [...userList].sort((a, b) => new Date(b.dateJoined).getTime() - new Date(a.dateJoined).getTime()).slice(0, 5);
  return <Shell active="dashboard"><PageTitle eyebrow="SYSTEM ADMINISTRATION" title="Workspace overview" subtitle="Manage users, roles, and access across the Thesis Tracker workspace." action={<Link href="/admin/users" className="btn btn-primary" data-testid="link-manage-users"><Users size={15} /> People &amp; access</Link>} />
    {users.isLoading ? <LoadingBlock rows={7} /> : users.isError ? <ErrorState retry={() => users.refetch()} /> : <>
      <section className="metric-grid admin-metrics">{metrics.map(([label, value, Icon]) => <div className="metric-card" key={label}><div className="metric-top"><span>{label}</span><Icon size={16} /></div><b className="metric-value font-data">{value}</b><small>{label === 'Users' ? 'All workspace accounts' : label === 'Individual Investors' ? 'Create and share theses' : label === 'Investment Analysts' ? 'Review shared research' : 'Manage accounts and access'}</small></div>)}</section>
      <section className="dashboard-columns admin-dashboard-columns">
        <div className="panel recent-panel"><div className="panel-heading"><div><div className="eyebrow">ACCOUNT CREATION</div><h2 className="font-display">Recent accounts</h2></div><Link href="/admin/users" className="text-link" data-testid="link-admin-people">People &amp; access <ArrowRight size={14} /></Link></div>
          {joinedRecently.length ? <div className="admin-activity-list">{joinedRecently.map((person) => <div className="admin-activity-row" key={person.id} data-testid={`account-joined-${person.id}`}><span className="avatar">{initials(person.displayName)}</span><span><b>{person.displayName}</b><small>{roleLabels[person.role]} · Joined {fmtDate(person.dateJoined)}</small></span></div>)}</div> : <p className="quiet-copy">No workspace accounts are available.</p>}
        </div>
        <div className="right-rail"><div className="system-status-card"><div className="market-heading"><div><span>SYSTEM STATUS</span><b>Workspace services</b></div><Server size={17} /></div><div className="system-status-line"><i className={health.data?.status === 'ok' ? 'health-online' : 'health-pending'} /><b>{health.isLoading ? 'Checking API health' : health.isError ? 'Health check unavailable' : health.data?.status === 'ok' ? 'API operational' : `API status: ${health.data?.status}`}</b></div><div className="system-status-line"><i className={current.data ? 'health-online' : 'health-pending'} /><b>{current.data?.demoMode ? 'Interactive demo enabled' : 'Authenticated session'}</b></div><small>{import.meta.env.DEV ? 'Development build' : 'Production build'} · Role-governed application access</small></div></div>
      </section>
    </>}
  </Shell>;
}
function EmptyTheses({ canCreate }: { canCreate: boolean }) {
  return <div className="empty-state empty-theses"><div className="empty-icon"><BookOpen size={21} /></div><h3>{canCreate ? 'Your first thesis starts here' : 'No theses in view yet'}</h3><p>{canCreate ? 'Write down the case, capture what needs to be true, and give your reasoning somewhere to grow.' : 'Theses appear here when they are shared with your account.'}</p>{canCreate && <Link href="/theses?new=1" className="btn btn-outline" data-testid="link-empty-create-thesis"><Plus size={15} /> Create thesis</Link>}</div>;
}

function ThesesPage() {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<Status>('all');
  const [newOpen, setNewOpen] = useState(false);
  const [location, setLocation] = useLocation();
  const user = useGetCurrentUser();
  const canCreateThesis = user.data?.role === 'individual_investor';
  const isAnalyst = user.data?.role === 'investment_analyst';
  useEffect(() => { if (canCreateThesis && new URLSearchParams(window.location.search).get('new')) setNewOpen(true); }, [canCreateThesis]);
  const params = useMemo(() => ({ ...(query.trim() ? { search: query.trim() } : {}), ...(status !== 'all' ? { status } : {}) }), [query, status]);
  const theses = useListTheses(params, { query: { queryKey: getListThesesQueryKey(params) } });
  const showCreate = () => { if (!canCreateThesis) return; setNewOpen(true); if (location.includes('?')) setLocation('/theses'); };
  return <Shell active="theses"><PageTitle eyebrow={isAnalyst ? 'COLLABORATIVE RESEARCH' : 'YOUR RESEARCH LIBRARY'} title={isAnalyst ? 'Shared theses' : 'Thesis Library'} subtitle={isAnalyst ? 'Theses available to you' : 'A searchable record of investment reasoning, evidence, and revisions.'} action={canCreateThesis ? <Btn onClick={showCreate} data-testid="button-new-thesis"><Plus size={16} /> New Thesis</Btn> : undefined} />
    <div className="library-toolbar"><label className="search-box"><Search size={17} /><input type="search" placeholder="Search company, title, or reasoning…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search theses" data-testid="input-search-theses" />{query && <button onClick={() => setQuery('')} aria-label="Clear search"><X size={14} /></button>}</label><label className="filter-select"><Filter size={15} /><select value={status} onChange={(e) => setStatus(e.target.value as Status)} aria-label="Filter by status" data-testid="select-thesis-status"><option value="all">All statuses</option><option value="active">Active</option><option value="under_review">Under Review</option><option value="archived">Archived</option></select><ChevronDown size={14} /></label><span className="result-count">{theses.data?.length ?? 0} {theses.data?.length === 1 ? 'thesis' : 'theses'}</span></div>
     {theses.isLoading ? <div className="panel"><LoadingBlock rows={6} /></div> : theses.isError ? <ErrorState retry={() => theses.refetch()} /> : theses.data?.length ? <div className="library-list">{theses.data.map((thesis, index) => <Link href={`/theses/${thesis.id}`} key={thesis.id} className="library-card" data-testid={`card-thesis-${thesis.id}`}><div className="library-index font-data">{String(index + 1).padStart(2, '0')}</div><div className="library-main"><div className="library-heading"><span className="company-name">{thesis.investmentName}</span><div className="library-status">{isAnalyst && thesis.accessLevel && <span className={`access-badge access-${thesis.accessLevel}`}>{thesis.accessLevel.toUpperCase()}</span>}<StatusPill status={thesis.status} /></div></div><h2 className="font-display">{thesis.title}</h2><p>{thesis.reasoning}</p><div className="library-meta"><span><Clock3 size={13} /> Updated {fmtDate(thesis.updatedAt)}</span><span><FileText size={13} /> {countLabel(thesis.researchCount, 'research source')}</span><span><Layers3 size={13} /> {countLabel(thesis.assumptionCount, 'assumption')}</span><span><ShieldAlert size={13} /> {countLabel(thesis.riskCount, 'risk')}</span>{!isAnalyst && thesis.accessLevel && <span className="shared-tag"><Users size={13} /> Shared · {thesis.accessLevel === 'view' ? 'View' : 'Contribute'}</span>}</div></div><ArrowRight size={18} className="row-arrow" /></Link>)}</div> : <div className="panel"><div className="empty-state"><div className="empty-icon"><Search size={20} /></div><h3>{query || status !== 'all' ? 'No matching theses' : canCreateThesis ? 'A blank page is a good place to begin' : 'No theses in view yet'}</h3><p>{query || status !== 'all' ? 'Try another phrase or clear the selected status.' : canCreateThesis ? 'Keep your investment reasoning, assumptions, and research together.' : 'Theses appear here when they are shared with your account.'}</p>{query || status !== 'all' ? <Btn variant="outline" onClick={() => { setQuery(''); setStatus('all'); }}>Clear filters</Btn> : canCreateThesis && <Btn onClick={showCreate}><Plus size={15} /> Create thesis</Btn>}</div></div>}
     {newOpen && canCreateThesis && <NewThesisModal close={() => setNewOpen(false)} />}
  </Shell>;
}

function ThesisDetailPage() {
  const params = useParams<{ thesisId: string }>();
  const id = params.thesisId;
  const query = useGetThesis(id, { query: { queryKey: getGetThesisQueryKey(id), retry: false } });
  const permissions = useListThesisPermissions(id, { query: { queryKey: getListThesisPermissionsQueryKey(id), enabled: query.data?.accessLevel === null } });
  const collaborators = useListCollaborators({ query: { queryKey: getListCollaboratorsQueryKey(), enabled: query.data?.accessLevel === null } });
  const update = useUpdateThesis();
  const client = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState('');
  const [investment, setInvestment] = useState('');
  const [reasoning, setReasoning] = useState('');
  const [newAssumption, setNewAssumption] = useState('');
  const [newRisk, setNewRisk] = useState('');
  const [riskSeverity, setRiskSeverity] = useState<'low' | 'medium' | 'high'>('medium');
  const [newRiskMitigation, setNewRiskMitigation] = useState('');
  const [newResearch, setNewResearch] = useState(false);
  const [newPermission, setNewPermission] = useState('');
  const [manageAccess, setManageAccess] = useState(false);
  const [permissionLevel, setPermissionLevel] = useState<AccessLevel>('view');
  const [toast, setToast] = useState('');
  const [editingAssumptionId, setEditingAssumptionId] = useState<string | null>(null);
  const [assumptionDraft, setAssumptionDraft] = useState('');
  const [editingRiskId, setEditingRiskId] = useState<string | null>(null);
  const [riskDescriptionDraft, setRiskDescriptionDraft] = useState('');
  const [riskMitigationDraft, setRiskMitigationDraft] = useState('');
  const viewer=useGetCurrentUser().data;
  const myName=useDisplayName(viewer);
  const byline=(id:string,name:string)=>personLabel(name,viewer?.id,myName,id);
  const detail = query.data;
  const symbol=tickerOf(detail?.investmentName ?? "");
  useEffect(() => {
    if (!detail || window.location.hash !== '#evidence') return;
    const frame = requestAnimationFrame(() => {
      const section = document.getElementById('evidence');
      section?.focus({ preventScroll: true });
      section?.scrollIntoView({ block: 'start' });
    });
    return () => cancelAnimationFrame(frame);
  }, [detail?.id]);
  useEffect(() => { if (detail) { setTitle(detail.title); setInvestment(detail.investmentName); setReasoning(detail.reasoning); } }, [detail?.id]);
  const createAssumption = useCreateAssumption();
  const updateAssumption = useUpdateAssumption();
  const deleteAssumption = useDeleteAssumption();
  const createRisk = useCreateRisk();
  const updateRisk = useUpdateRisk();
  const deleteRisk = useDeleteRisk();
  const addResearch = useAddResearch();
  const grant = useGrantThesisPermission();
  const revoke = useRevokeThesisPermission();
  const invalidate = () => {
    client.invalidateQueries({ queryKey: getGetThesisQueryKey(id) });
    client.invalidateQueries({ queryKey: getListThesisPermissionsQueryKey(id) });
    client.invalidateQueries({ queryKey: getListThesesQueryKey() });
    client.invalidateQueries({ queryKey: getGetDashboardQueryKey() });
  };
  const flash = (message: string) => { setToast(message); window.setTimeout(() => setToast(''), 3200); };
  const saveThesis = () => update.mutate({ thesisId: id, data: { title, investmentName: investment, reasoning } }, { onSuccess: () => { setEditing(false); invalidate(); flash('Thesis saved. A revision was recorded.'); }, onError: () => flash('Could not save changes.') });
  if (query.isLoading) return <Shell active="detail"><LoadingBlock rows={9} /></Shell>;
  if (query.isError && (query.error as { status?: number } | null)?.status === 404) return <Shell active="detail"><section data-testid="status-thesis-unavailable"><PageTitle eyebrow="THESIS ACCESS" title="Thesis unavailable" subtitle="This thesis does not exist or is no longer shared with you." /><Link href="/theses" className="text-link" data-testid="link-return-to-theses">Return to theses <ArrowRight size={15} /></Link></section></Shell>;
  if (query.isError || !detail) return <Shell active="detail"><ErrorState retry={() => query.refetch()} /></Shell>;
  const isOwner = detail.accessLevel === null;
  const canEdit = isOwner;
  const canContribute = isOwner || detail.accessLevel === 'contribute';
  const currentPermissions = permissions.data ?? detail.permissions ?? [];
  return <Shell active="detail"><div className="detail-back"><Link href="/theses" className="text-link" data-testid="link-back-theses">← {detail.accessLevel ? 'Shared theses' : 'Thesis Library'}</Link><div className="detail-tools">{isOwner && <><button className="quiet-action" onClick={() => setEditing(!editing)} data-testid="button-edit-thesis"><PencilLine size={15} /> {editing ? 'Stop editing' : 'Edit thesis'}</button><label className="status-control"><span>STATUS</span><select value={detail.status} onChange={(e) => update.mutate({ thesisId: id, data: { status: e.target.value as ThesisStatus } }, { onSuccess: invalidate })} aria-label="Thesis status" data-testid="select-thesis-status"><option value="active">Active</option><option value="under_review">Under Review</option><option value="archived">Archived</option></select></label><button className="btn btn-outline manage-access-trigger" onClick={() => { setManageAccess(true); document.getElementById('collaborator-access')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }} data-testid="button-manage-access"><Users size={15} /> Manage access</button></>}{!isOwner && <span className="your-access" data-testid="status-your-access">Your access: {detail.accessLevel === 'view' ? 'View' : 'Contribute'}</span>}</div></div>
    <div className="detail-head"><div className="eyebrow">INVESTMENT THESIS / {detail.investmentName.toUpperCase()}</div>{editing ? <div className="edit-fields"><input value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Thesis title" data-testid="input-edit-thesis-title" /><input value={investment} onChange={(e) => setInvestment(e.target.value)} aria-label="Investment name" data-testid="input-edit-investment-name" /><small>Include a US ticker in parentheses for price history, e.g. Amazon (AMZN).</small></div> : <><h1 className="font-display">{detail.title}</h1><div className="detail-meta"><StatusPill status={detail.status} /><span>Owned by {byline(detail.ownerId,detail.ownerName)}</span><span>Updated {fmtDate(detail.updatedAt)}</span>{detail.accessLevel && <span className="shared-tag"><Users size={13} /> {detail.accessLevel === 'view' ? 'View' : 'Contribute'} access</span>}</div></>}</div>
    {editing && <div className="edit-reasoning"><label>Core reasoning<textarea value={reasoning} onChange={(e) => setReasoning(e.target.value)} rows={6} /></label><div className="inline-actions"><Btn variant="quiet" onClick={() => setEditing(false)}>Cancel</Btn><Btn onClick={saveThesis} disabled={update.isPending}>{update.isPending && <LoaderCircle size={14} className="spin" />} Save changes</Btn></div></div>}
    <div className="detail-layout"><div className="detail-main">
      <section className="detail-section reasoning-section"><div className="section-heading"><div><div className="eyebrow">THE INVESTMENT CASE</div><h2 className="font-display">Reasoning</h2></div><span className="section-mark">01</span></div><p className="reasoning-copy">{detail.reasoning}</p></section>
       <section className="detail-section"><div className="section-heading"><div><div className="eyebrow">CONDITIONS FOR THE CASE</div><h2 className="font-display">Assumptions <span className="count-chip">{detail.assumptions.length}</span></h2></div><span className="section-mark">02</span></div><div className="record-list">{detail.assumptions.map((item, index) => <div className={`record-row ${isOwner ? 'owner-record' : ''}`} key={item.id}><span className="record-number">{String(index + 1).padStart(2, '0')}</span><span className={`assumption-state ${item.status}`} aria-hidden="true" />{editingAssumptionId === item.id ? <input className="record-edit-input" value={assumptionDraft} onChange={(e) => setAssumptionDraft(e.target.value)} aria-label="Edit assumption" data-testid={`input-assumption-${item.id}`} /> : <p><span className="assumption-label">{item.status}</span>{item.description}</p>}{editingAssumptionId === item.id ? <><button className="mini-action" title="Save assumption" onClick={() => updateAssumption.mutate({ assumptionId: item.id, data: { description: assumptionDraft.trim() } }, { onSuccess: () => { setEditingAssumptionId(null); invalidate(); } })} disabled={!assumptionDraft.trim() || updateAssumption.isPending} aria-label="Save assumption"><Check size={14} /></button><button className="mini-action" title="Cancel edit" onClick={() => setEditingAssumptionId(null)} aria-label="Cancel assumption edit"><X size={14} /></button></> : <><button className="mini-action" title="Edit assumption" onClick={() => { setEditingAssumptionId(item.id); setAssumptionDraft(item.description); }} disabled={!canEdit} aria-label="Edit assumption"><PencilLine size={14} /></button><button className="mini-action" title={item.status === 'active' ? 'Mark revised' : 'Mark active'} onClick={() => updateAssumption.mutate({ assumptionId: item.id, data: { status: item.status === 'active' ? 'revised' : 'active' } }, { onSuccess: invalidate })} disabled={!canEdit} aria-label="Toggle assumption status"><Check size={14} /></button><button className="mini-action danger" title="Delete assumption" onClick={() => window.confirm('Remove this assumption from the thesis?') && deleteAssumption.mutate({ assumptionId: item.id }, { onSuccess: invalidate })} disabled={!canEdit} aria-label="Delete assumption"><Trash2 size={14} /></button></>}</div>)}{!detail.assumptions.length && <p className="quiet-copy">No assumptions have been written down yet.</p>}</div>{canEdit && <form className="add-inline" onSubmit={(e) => { e.preventDefault(); if (newAssumption.trim()) createAssumption.mutate({ thesisId: id, data: { description: newAssumption.trim(), status: 'active' } }, { onSuccess: () => { setNewAssumption(''); invalidate(); } }); }}><input value={newAssumption} onChange={(e) => setNewAssumption(e.target.value)} placeholder="Add an assumption worth testing…" aria-label="New assumption" data-testid="input-new-assumption" /><button type="submit" disabled={!newAssumption.trim() || createAssumption.isPending} data-testid="button-add-assumption"><Plus size={15} /> Add</button></form>}</section>
        <section className="detail-section"><div className="section-heading"><div><div className="eyebrow">WHAT COULD BREAK THE CASE</div><h2 className="font-display">Risks <span className="count-chip">{detail.risks.length}</span></h2></div><span className="section-mark">03</span></div><div className="risk-list">{detail.risks.map((risk) => <article className={`risk-card ${isOwner ? 'owner-risk' : ''}`} key={risk.id}><div className="risk-card-head"><span className={`severity severity-${risk.severity}`}>{risk.severity} risk</span><div><button className="mini-action" title="Edit risk" aria-label="Edit risk" onClick={() => { setEditingRiskId(risk.id); setRiskDescriptionDraft(risk.description); setRiskMitigationDraft(risk.mitigation); }} disabled={!canEdit}><PencilLine size={14} /></button><button className="mini-action" title="Change severity" aria-label="Change risk severity" onClick={() => updateRisk.mutate({ riskId: risk.id, data: { severity: risk.severity === 'high' ? 'medium' : risk.severity === 'medium' ? 'low' : 'high' } }, { onSuccess: invalidate })} disabled={!canEdit}><MoreHorizontal size={15} /></button><button className="mini-action danger" title="Delete risk" aria-label="Delete risk" onClick={() => window.confirm('Remove this risk?') && deleteRisk.mutate({ riskId: risk.id }, { onSuccess: invalidate })} disabled={!canEdit}><Trash2 size={14} /></button></div></div>{editingRiskId === risk.id ? <div className="risk-edit-fields"><textarea value={riskDescriptionDraft} onChange={(e) => setRiskDescriptionDraft(e.target.value)} aria-label="Edit risk description" data-testid={`input-risk-description-${risk.id}`} /><textarea value={riskMitigationDraft} onChange={(e) => setRiskMitigationDraft(e.target.value)} aria-label="Edit risk mitigation" data-testid={`input-risk-mitigation-${risk.id}`} /><div className="inline-actions"><Btn variant="quiet" type="button" onClick={() => setEditingRiskId(null)}>Cancel</Btn><Btn type="button" disabled={!riskDescriptionDraft.trim() || !riskMitigationDraft.trim() || updateRisk.isPending} onClick={() => updateRisk.mutate({ riskId: risk.id, data: { description: riskDescriptionDraft.trim(), mitigation: riskMitigationDraft.trim() } }, { onSuccess: () => { setEditingRiskId(null); invalidate(); } })}>Save risk</Btn></div></div> : <><p>{risk.description}</p><div className="mitigation"><span>MITIGATION / WATCH FOR</span>{risk.mitigation}</div></>}</article>)}{!detail.risks.length && <p className="quiet-copy">No risks recorded. Consider what would invalidate the thesis.</p>}</div>{canEdit && <form className="add-risk-form" onSubmit={(e) => { e.preventDefault(); if (newRisk.trim() && newRiskMitigation.trim()) createRisk.mutate({ thesisId: id, data: { description: newRisk.trim(), severity: riskSeverity, mitigation: newRiskMitigation.trim() } }, { onSuccess: () => { setNewRisk(''); setNewRiskMitigation(''); invalidate(); } }); }}><textarea value={newRisk} onChange={(e) => setNewRisk(e.target.value)} placeholder="Describe a risk to the thesis…" aria-label="New risk" rows={2} data-testid="input-new-risk" /><textarea value={newRiskMitigation} onChange={(e) => setNewRiskMitigation(e.target.value)} placeholder="How will you monitor or reduce it?" aria-label="Risk mitigation" rows={2} data-testid="input-new-risk-mitigation" /><div><select value={riskSeverity} onChange={(e) => setRiskSeverity(e.target.value as typeof riskSeverity)} aria-label="Risk severity" data-testid="select-new-risk-severity"><option value="low">Low severity</option><option value="medium">Medium severity</option><option value="high">High severity</option></select><button type="submit" disabled={!newRisk.trim() || !newRiskMitigation.trim() || createRisk.isPending} data-testid="button-add-risk"><Plus size={14} /> Add risk</button></div></form>}</section>
       <section id="evidence" tabIndex={-1} aria-label="Research evidence" className="detail-section"><div className="section-heading"><div><div className="eyebrow">SOURCE MATERIAL</div><h2 className="font-display">Research Evidence <span className="count-chip">{detail.research.length}</span></h2></div><span className="section-mark">04</span></div><div className="research-list">{detail.research.map((item) => <article className="research-row" key={item.id}><div className="source-icon"><Globe2 size={16} /></div><div className="research-content"><div className="research-title"><ResearchSourceLink sourceUrl={item.sourceUrl} testId={`link-research-source-${item.id}`}>{item.title}</ResearchSourceLink><span>{item.sourceType}</span></div><p>{item.summary}</p><small>Added by {byline(item.addedByUserId,item.addedByName)} · {fmtDate(item.dateAdded)}</small></div></article>)}{!detail.research.length && <p className="quiet-copy">No source notes yet. Attach research that supports or challenges the case.</p>}</div><ResearchPermissionNote accessLevel={detail.accessLevel} />{canContribute && (newResearch ? <ResearchForm onCancel={() => setNewResearch(false)} onSubmit={(data) => addResearch.mutate({ thesisId: id, data }, { onSuccess: () => { setNewResearch(false); invalidate(); flash('Research Evidence added.'); }, onError: () => flash('Could not add Research Evidence.') })} pending={addResearch.isPending} /> : <button className="add-research" onClick={() => setNewResearch(true)} data-testid="button-add-research"><Plus size={15} /> Add Research Evidence</button>)}</section>
      {symbol && <Suspense fallback={<p role="status">Loading price history…</p>}><MarketHistoryChart key={symbol} symbol={symbol} /></Suspense>}
    </div><aside className="detail-aside"><div className="aside-card"><div className="eyebrow">THESIS RECORD</div><div className="record-stat"><span>Created</span><b>{fmtDate(detail.createdAt)}</b></div><div className="record-stat"><span>Last updated</span><b>{fmtDate(detail.updatedAt)}</b></div><div className="record-stat"><span>Evidence sources</span><b>{detail.research.length}</b></div><div className="record-stat"><span>Revision entries</span><b>{detail.revisions.length}</b></div></div>
       <div className="aside-card" id="collaborator-access">
         <div className="collab-head">
           <div><div className="eyebrow">SHARED THINKING</div><h3 className="font-display">Collaborators</h3></div>
           <Users size={16} />
         </div>
         {currentPermissions.length ? (
           <div className="permission-list">
             {currentPermissions.map((permission) => (
               <div className="permission-row" key={permission.id}>
                 <div className="avatar small-avatar">{initials(permission.collaboratorName)}</div>
                 <div><b>{permission.collaboratorName}</b><small>{permission.collaboratorEmail}</small></div>
                 <div className="permission-access">
                   {isOwner ? (
                     <select
                       aria-label={`Access for ${permission.collaboratorName}`}
                       data-testid={`select-permission-${permission.collaboratorUserId}`}
                       value={permission.accessLevel}
                       disabled={grant.isPending}
                       onChange={(event) => grant.mutate({
                         thesisId: id,
                         collaboratorId: permission.collaboratorUserId,
                         data: { accessLevel: event.target.value as AccessLevel },
                       }, {
                         onSuccess: invalidate,
                         onError: () => flash('Could not update collaborator access.'),
                       })}
                     >
                       <option value="view">View</option>
                       <option value="contribute">Contribute</option>
                     </select>
                   ) : permission.accessLevel === 'view' ? 'View' : 'Contribute'}
                   {isOwner && <button onClick={() => window.confirm(`Remove ${permission.collaboratorName}'s access?`) && revoke.mutate({ thesisId: id, collaboratorId: permission.collaboratorUserId }, { onSuccess: invalidate })} aria-label={`Remove access for ${permission.collaboratorName}`} disabled={revoke.isPending} data-testid={`button-revoke-access-${permission.collaboratorUserId}`}><X size={13} /></button>}
                 </div>
               </div>
             ))}
           </div>
         ) : <p className="quiet-copy">Only you can access this thesis.</p>}
         {isOwner && <>
           {!manageAccess ? (
             <button className="manage-access-inline" onClick={() => setManageAccess(true)} data-testid="button-open-manage-access">Manage access <ArrowRight size={13} /></button>
           ) : (
             <form className="share-form" onSubmit={(e) => {
               e.preventDefault();
               if (newPermission) grant.mutate({ thesisId: id, collaboratorId: newPermission, data: { accessLevel: permissionLevel } }, {
                 onSuccess: () => { setNewPermission(''); invalidate(); flash('Collaborator access updated.'); },
                 onError: () => flash('Could not update collaborator access.'),
               });
             }}>
               <p className="quiet-copy">Choose an Investment Analyst and assign View or Contribute access.</p>
               <label>Choose collaborator<select value={newPermission} onChange={(e) => setNewPermission(e.target.value)} aria-label="Choose collaborator" data-testid="select-collaborator"><option value="">Select a collaborator…</option>{(collaborators.data ?? []).filter((person) => person.id !== detail.ownerId && !currentPermissions.some((permission) => permission.collaboratorUserId === person.id)).map((person) => <option key={person.id} value={person.id}>{person.displayName} · {person.email}</option>)}</select></label>
               <label>Permission<select value={permissionLevel} onChange={(e) => setPermissionLevel(e.target.value as AccessLevel)} aria-label="Permission" data-testid="select-access-level"><option value="view">View</option><option value="contribute">Contribute</option></select></label>
               <div className="inline-actions"><Btn type="button" variant="quiet" onClick={() => setManageAccess(false)}>Done</Btn><Btn type="submit" variant="outline" disabled={!newPermission || grant.isPending}><Plus size={14} /> {grant.isPending ? 'Saving…' : 'Grant access'}</Btn></div>
             </form>
           )}
         </>}
       </div>
      <div className="aside-card revision-card"><div className="eyebrow">CHANGE HISTORY</div><h3 className="font-display">Revision History</h3>{detail.revisions.length ? <div className="revision-list">{detail.revisions.map((revision) => <div className="revision-row" key={revision.id}><span className="revision-dot" /><div><p>{revision.changeSummary}</p><small>{byline(revision.changedByUserId,revision.changedByName)} · {fmtDate(revision.changedAt)}</small></div></div>)}</div> : <p className="quiet-copy">Saved changes to this thesis will be recorded here.</p>}</div>
    </aside></div>{toast && <div className="toast-note"><Check size={16} /> {toast}</div>}
  </Shell>;
}
const researchSourceTypes = ['Article', 'Filing', 'Earnings call', 'Company report', 'Market observation', 'Industry report', 'Other'] as const;

function ResearchForm({ onCancel, onSubmit, pending }: { onCancel: () => void; onSubmit: (data: { sourceType: typeof researchSourceTypes[number]; title: string; sourceUrl?: string; summary: string }) => void; pending: boolean }) {
  const [title, setTitle] = useState('');
  const [sourceType, setSourceType] = useState<typeof researchSourceTypes[number]>('Article');
  const [sourceUrl, setSourceUrl] = useState('');
  const [urlError, setUrlError] = useState('');
  const [summary, setSummary] = useState('');
  return (
    <form className="research-form" onSubmit={(event) => {
      event.preventDefault();
      const parsedUrl = parseResearchUrl(sourceUrl);
      if (!parsedUrl.success) {
        setUrlError(researchUrlError);
        return;
      }
      setUrlError('');
      onSubmit({ title, sourceType, sourceUrl: parsedUrl.url || undefined, summary });
    }}>
      <div className="research-form-grid">
        <label>Evidence title *<input value={title} onChange={(event) => setTitle(event.target.value)} required placeholder="Source title" aria-label="Source title" data-testid="input-research-title" /></label>
        <label>Source type *<select value={sourceType} onChange={(event) => setSourceType(event.target.value as typeof researchSourceTypes[number])} aria-label="Source type" data-testid="select-research-source-type">
          {researchSourceTypes.map((type) => <option key={type} value={type}>{type}</option>)}
        </select></label>
      </div>
      <label>Source URL <span className="field-hint">Optional</span><input value={sourceUrl} onChange={(event) => { setSourceUrl(event.target.value); setUrlError(''); }} onBlur={() => setUrlError(parseResearchUrl(sourceUrl).success ? '' : researchUrlError)} type="url" placeholder="https://source-url.com" aria-label="Source URL" aria-invalid={!!urlError} aria-describedby={urlError ? 'research-url-error' : undefined} data-testid="input-research-url" /></label>
      {urlError && <p id="research-url-error" role="alert" className="research-help">{urlError}</p>}
      <label>Summary *<textarea value={summary} onChange={(event) => setSummary(event.target.value)} required rows={3} placeholder="What is relevant to the thesis?" aria-label="Research summary" data-testid="input-research-summary" /></label>
      <p className="research-help">Add a short summary of why this research matters to the investment thesis. A source URL is optional when the evidence does not come from a website.</p>
      <div className="inline-actions">
        <Btn variant="quiet" type="button" onClick={onCancel} data-testid="button-cancel-research">Cancel</Btn>
        <Btn type="submit" disabled={pending || !title.trim() || !summary.trim()} data-testid="button-save-research">{pending && <LoaderCircle size={14} className="spin" />} Save Research Evidence</Btn>
      </div>
    </form>
  );
}

function AdminUsersPage() {
  const demoEnabled = useDemoAccessEnabled();
  const users = useListUsers();
  const updateRole = useUpdateUserRole();
  const updateWorkspaceAccess = useUpdateUserWorkspaceAccess();
  const current = useGetCurrentUser();
  const client = useQueryClient();
  const [, setLocation] = useLocation();
  const [search, setSearch] = useState('');
  const [message, setMessage] = useState('');
  const [messageError, setMessageError] = useState(false);
  const list = (users.data ?? []).filter((user) => `${user.displayName} ${user.email} ${user.username}`.toLowerCase().includes(search.toLowerCase()));
  return (
    <Shell active="admin">
      <PageTitle eyebrow="SYSTEM ADMINISTRATION" title="People & access" subtitle="Manage users, roles, and access across the Thesis Tracker workspace." />
      <div className="admin-notice">
        <Shield size={18} />
        <div>
          <b>Roles define workspace capabilities</b>
          <p>Application roles are managed here. Thesis collaboration and private data access remain controlled by the API.</p>
          {current.data?.demoPersona && <p>The three demo roles are fixed. Demo administrators can edit only the two sample accounts marked editable.</p>}
        </div>
      </div>
      <div className="admin-toolbar">
        <label className="search-box">
          <Search size={17} />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Find a person by name or email…" aria-label="Search users" data-testid="input-search-users" />
        </label>
        <span className="result-count">{users.data?.length ?? 0} accounts</span>
      </div>
      {message && (
        <div className={`inline-success ${messageError ? 'inline-error' : ''}`} role={messageError ? 'alert' : 'status'} data-testid="status-role-update">
          <Check size={15} />{message}
          <button onClick={() => setMessage('')} aria-label="Dismiss message" data-testid="button-dismiss-role-message"><X size={14} /></button>
        </div>
      )}
      {users.isLoading ? (
        <div className="panel"><LoadingBlock rows={7} /></div>
      ) : users.isError ? (
        <ErrorState retry={() => users.refetch()} />
      ) : (
        <div className="users-table-wrap">
          <table className="users-table">
            <thead>
              <tr><th>USER</th><th>DATE JOINED</th><th>APPLICATION ROLE</th><th>WORKSPACE ACCESS</th></tr>
            </thead>
            <tbody>
              {list.map((person) => (
                <tr key={person.id} data-testid={`row-user-${person.id}`}>
                  <td>
                    <div className="table-person">
                      <div className="avatar">{initials(person.displayName)}</div>
                      <div><b>{person.displayName}</b><small>{person.email}</small>{managementDemoIds.has(person.id) && <small>Editable demo account</small>}</div>
                    </div>
                  </td>
                  <td className="joined-date">{fmtDate(person.dateJoined)}</td>
                  <td>
                    {fixedDemoIds.has(person.id) ? (
                      <span className="account-role-readonly">{roleLabels[person.role]}</span>
                    ) : (
                      <select
                        aria-label={`Application role for ${person.displayName}`}
                        value={person.role}
                        disabled={updateRole.isPending}
                        data-testid={`select-user-role-${person.id}`}
                        onChange={(e) => {
                          const nextRole = e.target.value as Role;
                          if (!window.confirm(`Change ${person.displayName}’s application role to ${roleLabels[nextRole]}?`)) {
                            void client.invalidateQueries({ queryKey: getListUsersQueryKey() });
                            return;
                          }
                          updateRole.mutate({ userId: person.id, data: { role: nextRole } }, {
                            onSuccess: () => {
                              client.invalidateQueries({ queryKey: getListUsersQueryKey() });
                              client.invalidateQueries({ queryKey: getGetCurrentUserQueryKey() });
                              client.invalidateQueries({ queryKey: getListCollaboratorsQueryKey() });
                              client.invalidateQueries({ queryKey: getListThesesQueryKey() });
                              client.invalidateQueries({ queryKey: getGetDashboardQueryKey() });
                              setMessageError(false);
                              setMessage(`Role updated to ${roleLabels[nextRole]}.`);
                            },
                            onError: () => {
                              setMessageError(true);
                              setMessage('Role update failed. At least one active System Administrator must remain.');
                            },
                          });
                        }}
                      >
                        <option value="individual_investor">Individual Investor</option>
                        <option value="investment_analyst">Investment Analyst</option>
                        <option value="system_administrator">System Administrator</option>
                      </select>
                    )}
                  </td>
                  <td>
                    {fixedDemoIds.has(person.id) ? (
                      <span className="account-fixed-status">Demo account · Fixed</span>
                    ) : (
                      <select
                        aria-label={`Workspace access for ${person.displayName}`}
                        value={person.workspaceStatus}
                        disabled={updateWorkspaceAccess.isPending}
                        data-testid={`select-user-access-${person.id}`}
                        onChange={(e) => {
                          const nextStatus = e.target.value as WorkspaceAccessStatus;
                          const label = nextStatus === 'suspended' ? 'suspend' : 'reactivate';
                          if (!window.confirm(`Are you sure you want to ${label} ${person.displayName}’s workspace access?`)) {
                            void client.invalidateQueries({ queryKey: getListUsersQueryKey() });
                            return;
                          }
                          updateWorkspaceAccess.mutate({
                            userId: person.id,
                            data: { workspaceStatus: nextStatus },
                          }, {
                            onSuccess: () => {
                              client.invalidateQueries({ queryKey: getListUsersQueryKey() });
                              client.invalidateQueries({ queryKey: getListCollaboratorsQueryKey() });
                              client.invalidateQueries({ queryKey: getGetCurrentUserQueryKey() });
                              setMessageError(false);
                              setMessage(nextStatus === 'suspended' ? 'Workspace access suspended.' : 'Workspace access reactivated.');
                              if (current.data?.id === person.id && nextStatus === 'suspended') {
                                client.clear();
                                setLocation('/sign-in');
                              }
                            },
                            onError: () => {
                              setMessageError(true);
                              setMessage('Workspace access could not be changed. At least one active System Administrator must remain.');
                            },
                          });
                        }}
                      >
                        <option value="active">Active</option>
                        <option value="suspended">Suspended</option>
                      </select>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {list.length === 0 && (
            <div className="empty-state">
              <Users size={22} />
              <h3>No matching accounts</h3>
              <p>Try another name or email address.</p>
            </div>
          )}
        </div>
      )}
      <p className="admin-footnote"><LockKeyhole size={13} /> Account roles and access to individual theses are managed separately.</p>
      {current.data?.demoPersona && current.data?.role === 'system_administrator' && <ClassroomDemoReset />}
    </Shell>
  );
}

function ResearchPage() {
  const user = useGetCurrentUser();
  const theses = useListTheses();
  const sources = (theses.data ?? []).reduce((total, thesis) => total + thesis.researchCount, 0);
  const analyst = user.data?.role === 'investment_analyst';
  return <Shell active="research"><PageTitle eyebrow="RESEARCH INDEX" title="Research" subtitle={analyst ? 'Research Evidence attached to theses shared with you.' : 'A quick index of Research Evidence across your thesis library.'} />
    {theses.isLoading ? <div className="panel"><LoadingBlock rows={5} /></div> : theses.isError ? <ErrorState retry={() => theses.refetch()} /> : <>
      <div className="research-overview-summary"><div><span className="eyebrow">THESES WITH RESEARCH</span><b className="font-data">{theses.data?.filter((thesis) => thesis.researchCount > 0).length ?? 0}</b><small>thesis records</small></div><div><span className="eyebrow">RESEARCH EVIDENCE</span><b className="font-data">{sources}</b><small>sources across these theses</small></div><p>Evidence remains attached to its Investment Thesis, alongside reasoning, assumptions, risks, and Revision History.</p></div>
      {theses.data?.length ? <div className="research-index-list">{theses.data.map((thesis, index) => <Link href={`/theses/${thesis.id}#evidence`} className="research-index-row" key={thesis.id} data-testid={`link-research-thesis-${thesis.id}`}><span className="library-index font-data">{String(index + 1).padStart(2, '0')}</span><div><span className="company-name">{thesis.investmentName}</span><b className="font-display">{thesis.title}</b><small>{countLabel(thesis.researchCount, 'research source')} · Updated {fmtDate(thesis.updatedAt)}</small></div><ArrowRight size={17} className="row-arrow" /></Link>)}</div> : <div className="panel"><div className="empty-state"><div className="empty-icon"><Globe2 size={20} /></div><h3>No thesis records in view</h3><p>Research Evidence appears here when a thesis is available to your account.</p></div></div>}
    </>}
  </Shell>;
}

function ProtectedPage({ children }: { children: ReactNode }) {
  const current = useGetCurrentUser({
    query: { queryKey: getGetCurrentUserQueryKey(), retry: false },
  });
  if (current.isLoading) return <div className="route-loading"><LoadingBlock rows={4} /></div>;
  if (!current.data) return <Redirect to="/" />;
  return <>{children}</>;
}
function DashboardRoute() { return <ProtectedPage><DashboardPage /></ProtectedPage>; }
function ThesesRoute() {
  const current = useGetCurrentUser({ query: { queryKey: getGetCurrentUserQueryKey(), retry: false } });
  if (current.isLoading) return <div className="route-loading"><LoadingBlock rows={4} /></div>;
  if (!current.data) return <Redirect to="/" />;
  if (current.data.role === 'system_administrator') return <Redirect to="/dashboard" />;
  return <ThesesPage />;
}
function ThesisRoute() {
  const current = useGetCurrentUser({ query: { queryKey: getGetCurrentUserQueryKey(), retry: false } });
  if (current.isLoading) return <div className="route-loading"><LoadingBlock rows={4} /></div>;
  if (!current.data) return <Redirect to="/" />;
  if (current.data.role === 'system_administrator') return <Redirect to="/dashboard" />;
  return <ThesisDetailPage />;
}
function ResearchRoute() {
  const current = useGetCurrentUser({ query: { queryKey: getGetCurrentUserQueryKey(), retry: false } });
  if (current.isLoading) return <div className="route-loading"><LoadingBlock rows={4} /></div>;
  if (!current.data) return <Redirect to="/" />;
  if (current.data.role === 'system_administrator') return <Redirect to="/dashboard" />;
  return <ResearchPage />;
}
function AdminRoute() {
  const current = useGetCurrentUser({
    query: { queryKey: getGetCurrentUserQueryKey(), retry: false },
  });
  if (current.isLoading) return <div className="route-loading"><LoadingBlock rows={4} /></div>;
  if (!current.data) return <Redirect to="/" />;
  if (current.data.role !== 'system_administrator') return <Redirect to="/dashboard" />;
  return <AdminUsersPage />;
}
function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}
function WorkspaceAccessNotice({ suspended }: { suspended: boolean }) {
  const { signOut } = useClerk();
  const cache = useQueryClient();
  return <main className="workspace-access-notice">
    <Brand />
    <section className="access-notice-card" role="alert" data-testid="status-workspace-blocked">
      <ShieldAlert size={27} />
      <span className="eyebrow">WORKSPACE ACCESS</span>
      <h1 className="font-display">{suspended ? 'Workspace access suspended' : 'Workspace access unavailable'}</h1>
      <p>{suspended ? 'An administrator has suspended this account. Your records are preserved. Ask a workspace administrator to reactivate your access.' : 'This signed-in account cannot enter the workspace. Sign out and try again, or ask your workspace administrator for help.'}</p>
      <Btn onClick={() => {
        setDemoAccessHint(false);
        cache.clear();
        void signOut({ redirectUrl: `${window.location.origin}${basePath}/sign-in` });
      }} data-testid="button-blocked-sign-out"><LogOut size={15} /> Sign out</Btn>
    </section>
    <DemoAccessPanel />
  </main>;
}
function ClerkRouter() {
  const [, setLocation] = useLocation();
  if (!clerkPubKey || demoDocument) return <Routes />;
  return <ClerkProvider publishableKey={clerkPubKey} proxyUrl={clerkProxyUrl} appearance={clerkAppearance} signInUrl={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} localization={{ signIn: { start: { title: 'Welcome back', subtitle: 'Return to your research workspace', actionText: 'New to Thesis Tracker?', actionLink: 'Create an account' } }, signUp: { start: { title: 'Create your workspace', subtitle: 'A considered home for your investment thinking' } } }} routerPush={(to) => setLocation(stripBase(to))} routerReplace={(to) => setLocation(stripBase(to), { replace: true })}>
    <ClerkRouteContent />
  </ClerkProvider>;
}
function ClerkRouteContent() {
  const capabilities = useHealthCheck({ query: { retry: false, staleTime: 0, refetchInterval: 15_000 } });
  const demoEnabled = capabilities.data?.demoAccessEnabled === true;
  useEffect(() => {
    if (capabilities.data?.demoAccessEnabled === false && hasDemoAccessHint()) {
      setDemoAccessHint(false);
      window.location.replace(`${basePath}/sign-in`);
    }
  }, [capabilities.data?.demoAccessEnabled]);
  const {user:identity}=useUser();
  const profileName=identity?.fullName?.trim() || identity?.firstName?.trim() || identity?.username?.trim() || '';
  const { addListener,signOut } = useClerk();
  const { isSignedIn } = useAuth();
  const cache = useQueryClient();
  const current = useGetCurrentUser({
    query: {
      queryKey: getGetCurrentUserQueryKey(),
      enabled: Boolean(isSignedIn) || (demoEnabled && hasDemoAccessHint()),
      retry: false,
      refetchInterval: isSignedIn || demoEnabled ? 15_000 : false,
    },
  });
  const previousUserId = useRef<string | null | undefined>(undefined);
  useEffect(() => addListener(({ user }) => {
    const nextId = user?.id ?? null;
    if (previousUserId.current !== undefined && previousUserId.current !== nextId) cache.clear();
    previousUserId.current = nextId;
  }), [addListener, cache]);
  if (isSignedIn && current.isLoading) return <div className="route-loading"><LoadingBlock rows={4} /></div>;
  if (isSignedIn && current.isError) {
    return <WorkspaceAccessNotice suspended={(current.error as { status?: number } | null)?.status === 403} />;
  }
  return <AccountContext.Provider value={{signedIn:!!isSignedIn,profileName,logout:(url)=>{void signOut({redirectUrl:url})}}}><Routes /></AccountContext.Provider>;
}
function Routes(){
  return <>
    <Switch>
      <Route path="/demo" component={DemoPage} />
      <Route path="/" component={HomeRedirect} />
      <Route path="/sign-in/*?" component={AccountLogin} />
      <Route path="/sign-up/*?" component={SignUpPage} />
      <Route path="/dashboard" component={DashboardRoute} />
      <Route path="/theses" component={ThesesRoute} />
      <Route path="/theses/:thesisId" component={ThesisRoute} />
      <Route path="/research" component={ResearchRoute} />
      <Route path="/admin/users" component={AdminRoute} />
      <Route component={NotFound} />
    </Switch>
  </>;
}
function App() {
  return <QueryClientProvider client={queryClient}><TooltipProvider><WouterRouter base={basePath}><RoutedErrorBoundary><ClerkRouter /></RoutedErrorBoundary></WouterRouter><Toaster /></TooltipProvider></QueryClientProvider>;
}
export default App;
