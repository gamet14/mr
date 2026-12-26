import { useCallback, useEffect, useState } from 'react';
import { apiRequest, setAuthToken, type PublicBrandInfo, type WorkspaceData } from './lib/api.ts';
import { AuthView } from './components/AuthView.tsx';
import { Layout, type NavSectionId } from './components/Layout.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { ClientsPage } from './pages/ClientsPage.tsx';
import { InventoryPage } from './pages/InventoryPage.tsx';
import { QuotesPage } from './pages/QuotesPage.tsx';
import { ContractsPage } from './pages/ContractsPage.tsx';
import { MaintenancePage } from './pages/MaintenancePage.tsx';
import { BillingPage } from './pages/BillingPage.tsx';
import { ExpensesReportsPage } from './pages/ExpensesReportsPage.tsx';
import { AdminConfigPage } from './pages/AdminConfigPage.tsx';
import { addDaysISO, hasPermission, todayPanamaISO, type UserAccount } from './shared/types.ts';

export default function App() {
  const [brand, setBrand] = useState<PublicBrandInfo | null>(null);
  const [user, setUser] = useState<UserAccount | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceData | null>(null);
  const [activeSection, setActiveSection] = useState<NavSectionId>('dashboard');
  const [branchFilter, setBranchFilter] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadBrand = useCallback(async () => {
    try {
      const b = await apiRequest<PublicBrandInfo>('/api/public-brand');
      setBrand(b);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'No se pudo conectar con el servidor.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadWorkspace = useCallback(async () => {
    const data = await apiRequest<WorkspaceData>('/api/workspace');
    setWorkspace(data);
    setUser(data.user);
    if (data.branches.length === 1) {
      setBranchFilter(data.branches[0].id);
    }
  }, []);

  useEffect(() => {
    loadBrand();
  }, [loadBrand]);

  const handleAuthenticated = async (loggedInUser: UserAccount) => {
    setUser(loggedInUser);
    setLoading(true);
    setError(null);
    try {
      await loadWorkspace();
      if (hasPermission(loggedInUser, 'dashboard.view')) setActiveSection('dashboard');
      else if (hasPermission(loggedInUser, 'clients.view')) setActiveSection('clients');
      else if (hasPermission(loggedInUser, 'inventory.view')) setActiveSection('inventory');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error cargando espacio de trabajo.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    setAuthToken(null);
    setUser(null);
    setWorkspace(null);
    await loadBrand();
  };

  if (loading && !brand) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-600">
        Cargando MULTI RENT ERP...
      </div>
    );
  }

  if (error && !brand) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <div className="bg-white border border-red-200 rounded-xl p-6 max-w-md text-sm text-red-700">
          {error}
        </div>
      </div>
    );
  }

  if (!user || !workspace) {
    return brand ? <AuthView brand={brand} onAuthenticated={handleAuthenticated} /> : null;
  }

  const today = todayPanamaISO();
  const in3Days = addDaysISO(today, 3);
  const alertsCount = workspace.contracts.filter(
    (c) => ['Activo', 'Entregado', 'Vencido'].includes(c.status) && c.endDate <= in3Days
  ).length;

  return (
    <Layout
      company={workspace.company}
      user={workspace.user}
      branches={workspace.branches}
      activeBranchId={branchFilter}
      onBranchChange={setBranchFilter}
      activeSection={activeSection}
      onSelectSection={setActiveSection}
      alertsCount={alertsCount}
      onLogout={handleLogout}
    >
      {activeSection === 'dashboard' && (
        <DashboardPage data={workspace} branchFilter={branchFilter} onNavigate={setActiveSection} />
      )}
      {activeSection === 'clients' && (
        <ClientsPage data={workspace} branchFilter={branchFilter} onRefresh={loadWorkspace} />
      )}
      {activeSection === 'inventory' && (
        <InventoryPage data={workspace} branchFilter={branchFilter} onRefresh={loadWorkspace} />
      )}
      {activeSection === 'quotes' && (
        <QuotesPage data={workspace} branchFilter={branchFilter} onRefresh={loadWorkspace} />
      )}
      {activeSection === 'contracts' && (
        <ContractsPage data={workspace} branchFilter={branchFilter} onRefresh={loadWorkspace} />
      )}
      {activeSection === 'maintenance' && (
        <MaintenancePage data={workspace} branchFilter={branchFilter} onRefresh={loadWorkspace} />
      )}
      {activeSection === 'billing' && (
        <BillingPage data={workspace} branchFilter={branchFilter} onRefresh={loadWorkspace} />
      )}
      {activeSection === 'reports' && (
        <ExpensesReportsPage data={workspace} branchFilter={branchFilter} onRefresh={loadWorkspace} />
      )}
      {activeSection === 'admin' && (
        <AdminConfigPage data={workspace} onRefresh={loadWorkspace} />
      )}
    </Layout>
  );
}
