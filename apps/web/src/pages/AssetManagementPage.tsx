import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Layers,
  Plus,
  MapPin,
  Search,
  AlertCircle,
  Camera,
  FileText,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';

export const AssetManagementPage: React.FC = () => {
  const { t, isRtl } = useLanguage();
  const { isDemo } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [sites, setSites] = useState<any[]>([]);
  const [panels, setPanels] = useState<any[]>([]);
  const [selectedSiteId, setSelectedSiteId] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>(searchParams.get('panel') || '');
  const [showAddSiteModal, setShowAddSiteModal] = useState(false);
  const [showAddPanelModal, setShowAddPanelModal] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // New site form state
  const [newSiteName, setNewSiteName] = useState('');
  const [newSiteLocation, setNewSiteLocation] = useState('');
  const [newSiteCapacity, setNewSiteCapacity] = useState('2500');

  // New panel form state
  const [newPanelCode, setNewPanelCode] = useState('');
  const [newManufacturer, setNewManufacturer] = useState('LONGi Solar');
  const [newModelNumber, setNewModelNumber] = useState('LR5-72HBD-540M');
  const [newRatedPower, setNewRatedPower] = useState('540');

  useEffect(() => {
    loadAssets();
  }, []);

  const loadAssets = async () => {
    const s = await api.getSites();
    const p = await api.getPanels();
    setSites(s);
    setPanels(p);
  };

  const filteredPanels = panels.filter(panel => {
    const matchesSite = selectedSiteId === 'all' || panel.siteId === selectedSiteId;
    const matchesSearch =
      panel.panelCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
      panel.manufacturer.toLowerCase().includes(searchTerm.toLowerCase()) ||
      panel.modelNumber.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesSite && matchesSearch;
  });

  const handleCreateSite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSiteName || !newSiteLocation) return;
    setSaving(true);
    setSaveError(null);
    const { site, error } = await api.createSite({
      name: newSiteName,
      location: newSiteLocation,
      capacityKw: parseFloat(newSiteCapacity),
      installationDate: new Date().toISOString(),
    });
    setSaving(false);

    if (!site) {
      // The record was not stored, so the list must not pretend it was.
      setSaveError(error || 'Could not save the site.');
      return;
    }

    setSites(prev => [{ ...site, panelCount: 0 }, ...prev]);
    setShowAddSiteModal(false);
    setNewSiteName('');
    setNewSiteLocation('');
  };

  const handleCreatePanel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPanelCode || sites.length === 0) return;
    const targetSite = sites[0];
    setSaving(true);
    setSaveError(null);
    const { panel, error } = await api.createPanel({
      siteId: targetSite.id,
      panelCode: newPanelCode,
      manufacturer: newManufacturer,
      modelNumber: newModelNumber,
      ratedPowerWatts: parseFloat(newRatedPower),
      status: 'ACTIVE',
    });
    setSaving(false);

    if (!panel) {
      setSaveError(error || 'Could not register the module.');
      return;
    }

    setPanels(prev => [
      { ...panel, site: { name: targetSite.name } },
      ...prev,
    ]);
    setShowAddPanelModal(false);
    setNewPanelCode('');
  };

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-solar-navy-border/80">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            {t('assetsTitle')}
          </h1>
          <p className="text-sm text-slate-400 mt-1 max-w-2xl">{t('assetsSubtitle')}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setSaveError(null);
              setShowAddSiteModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-solar-navy-light text-slate-200 hover:text-white border border-solar-navy-border text-xs font-semibold transition-colors"
          >
            <Plus className="w-3.5 h-3.5 text-solar-teal" />
            <span>Add Solar Site</span>
          </button>
          <button
            onClick={() => {
              setSaveError(null);
              setShowAddPanelModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-solar-teal hover:bg-solar-teal-hover text-white text-xs font-bold shadow-glow transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Register Panel</span>
          </button>
        </div>
      </div>

      {isDemo && (
        <div className="p-3.5 rounded-xl bg-solar-amber/10 border border-solar-amber/30 text-solar-amber text-xs flex flex-wrap items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{t('assetsDemoNote')}</span>
          <Link to="/settings" className="underline font-semibold">
            {t('signInHere')}
          </Link>
        </div>
      )}

      {searchParams.get('panel') && (
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-solar-teal/15 text-solar-teal border border-solar-teal/30 text-[11px] font-mono">
            <FileText className="w-3 h-3" />
            {searchParams.get('panel')}
          </span>
          <button
            onClick={() => {
              const next = new URLSearchParams(searchParams);
              next.delete('panel');
              setSearchParams(next);
              setSearchTerm('');
            }}
            className="text-[11px] font-semibold text-slate-400 hover:text-white"
          >
            {t('clearFilter')}
          </button>
        </div>
      )}

      {/* Sites Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {sites.map(site => (
          <div
            key={site.id}
            onClick={() => setSelectedSiteId(selectedSiteId === site.id ? 'all' : site.id)}
            className={`glass-panel rounded-2xl p-5 border transition-all cursor-pointer ${
              selectedSiteId === site.id
                ? 'border-solar-teal shadow-glow bg-solar-teal/5'
                : 'border-solar-navy-border hover:border-solar-teal/40'
            }`}
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-bold text-white text-base">{site.name}</h3>
                <p className="text-xs text-slate-400 flex items-center gap-1 mt-1">
                  <MapPin className="w-3 h-3 text-solar-teal" />
                  <span>{site.location}</span>
                </p>
              </div>
              <span className="text-xs font-mono font-bold text-solar-teal" dir="ltr">
                {(site.capacityKw / 1000).toFixed(1)} MW
              </span>
            </div>
            <div className="mt-4 pt-3 border-t border-solar-navy-border/60 flex items-center justify-between text-xs text-slate-400">
              <span>{site.panelCount ?? 0} Registered Modules</span>
              <span className="text-solar-teal font-medium text-[11px]">Filter View →</span>
            </div>
          </div>
        ))}
      </div>

      {/* Search & Filter Toolbar */}
      <div className="glass-panel rounded-2xl p-4 border border-solar-navy-border flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search module code, brand, model..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-full ps-9 pe-4 py-2 bg-solar-navy-deep border border-solar-navy-border rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-solar-teal"
          />
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          <span className="text-xs text-slate-400 whitespace-nowrap">Site Filter:</span>
          <select
            value={selectedSiteId}
            onChange={e => setSelectedSiteId(e.target.value)}
            className="bg-solar-navy-deep border border-solar-navy-border rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-solar-teal"
          >
            <option value="all">All Solar Sites</option>
            {sites.map(s => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Panels Asset Table */}
      <div className="glass-panel rounded-2xl p-6 border border-solar-navy-border space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-white text-base">Registered Modules Fleet</h3>
          <span className="text-xs text-slate-400">
            Showing {filteredPanels.length} module assets
          </span>
        </div>

        {filteredPanels.length === 0 ? (
          <div className="rounded-xl border border-dashed border-solar-navy-border bg-solar-navy-card/30 px-4 py-10 text-center">
            <p className="text-sm font-semibold text-white">No modules yet</p>
            <p className="text-xs text-slate-400 mt-1">
              Register a panel to start tracking its condition and output.
            </p>
          </div>
        ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-start">
            <thead className="text-[11px] uppercase tracking-wider text-slate-400 bg-solar-navy-deep/60 border-b border-solar-navy-border">
              <tr>
                <th className="px-4 py-3">Asset Code</th>
                <th className="px-4 py-3">Manufacturer</th>
                <th className="px-4 py-3">Model Number</th>
                <th className="px-4 py-3">STC Power</th>
                <th className="px-4 py-3">Operational Status</th>
                <th className="px-4 py-3">Solar Site</th>
                <th className="px-4 py-3 text-end">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-solar-navy-border/40">
              {filteredPanels.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400 text-xs">
                    No modules match this filter.
                  </td>
                </tr>
              )}
              {filteredPanels.map(p => (
                <tr key={p.id} className="hover:bg-solar-navy-light/40 transition-colors">
                  <td className="px-4 py-3.5 font-bold font-mono text-white">{p.panelCode}</td>
                  <td className="px-4 py-3.5 text-slate-300">{p.manufacturer}</td>
                  <td className="px-4 py-3.5 font-mono text-slate-300">{p.modelNumber}</td>
                  <td className="px-4 py-3.5 font-mono text-solar-teal">
                    <span dir="ltr" className="inline-block">
                      {p.ratedPowerWatts} W
                    </span>
                  </td>
                  <td className="px-4 py-3.5">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                        p.status === 'ACTIVE'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : p.status === 'MAINTENANCE'
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-rose-500/20 text-rose-300'
                      }`}
                    >
                      {p.status}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-slate-400">{p.site?.name || 'Helios Array'}</td>
                  <td className="px-4 py-3.5 text-end whitespace-nowrap space-x-3">
                    <Link
                      to={`/reports?panel=${encodeURIComponent(p.panelCode)}`}
                      className="text-solar-teal hover:underline font-semibold"
                    >
                      {t('viewModuleReadings')}
                    </Link>
                    <Link
                      to={`/studio?panelId=${encodeURIComponent(p.id)}&panelCode=${encodeURIComponent(
                        p.panelCode
                      )}`}
                      className="text-slate-300 hover:text-white hover:underline font-semibold"
                    >
                      {t('inspectModule')}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}
      </div>

      {/* Add Site Modal */}
      {showAddSiteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="glass-panel bg-solar-navy-deep rounded-2xl p-6 border border-solar-navy-border w-full max-w-md space-y-4">
            <h3 className="font-bold text-white text-lg">Add New Solar Site</h3>
            {saveError && (
              <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-[11px] flex items-start gap-2">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>
                  <strong className="font-semibold">{t('saveFailedTitle')}:</strong> {saveError}
                </span>
              </div>
            )}
            <form onSubmit={handleCreateSite} className="space-y-3 text-xs">
              <div>
                <label className="text-slate-300">Site Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Sonoran Desert Array"
                  value={newSiteName}
                  onChange={e => setNewSiteName(e.target.value)}
                  className="w-full mt-1 bg-solar-navy-card border border-solar-navy-border rounded-xl px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="text-slate-300">Geographic Location</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Phoenix, Arizona, USA"
                  value={newSiteLocation}
                  onChange={e => setNewSiteLocation(e.target.value)}
                  className="w-full mt-1 bg-solar-navy-card border border-solar-navy-border rounded-xl px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="text-slate-300">Nominal Capacity (kW)</label>
                <input
                  type="number"
                  required
                  value={newSiteCapacity}
                  onChange={e => setNewSiteCapacity(e.target.value)}
                  className="w-full mt-1 bg-solar-navy-card border border-solar-navy-border rounded-xl px-3 py-2 text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAddSiteModal(false)}
                  className="px-4 py-2 rounded-xl bg-solar-navy-light text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className={`px-4 py-2 rounded-xl text-white font-bold ${
                    saving ? 'bg-slate-600 cursor-not-allowed' : 'bg-solar-teal'
                  }`}
                >
                  {saving ? t('loading') : 'Create Site'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Panel Modal */}
      {showAddPanelModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="glass-panel bg-solar-navy-deep rounded-2xl p-6 border border-solar-navy-border w-full max-w-md space-y-4">
            <h3 className="font-bold text-white text-lg">Register Solar Module</h3>
            {saveError && (
              <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-[11px] flex items-start gap-2">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>
                  <strong className="font-semibold">{t('saveFailedTitle')}:</strong> {saveError}
                </span>
              </div>
            )}
            <form onSubmit={handleCreatePanel} className="space-y-3 text-xs">
              <div>
                <label className="text-slate-300">Asset Code</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. HEL-STR02-MOD08"
                  value={newPanelCode}
                  onChange={e => setNewPanelCode(e.target.value)}
                  className="w-full mt-1 bg-solar-navy-card border border-solar-navy-border rounded-xl px-3 py-2 text-white font-mono"
                />
              </div>
              <div>
                <label className="text-slate-300">Manufacturer</label>
                <input
                  type="text"
                  required
                  value={newManufacturer}
                  onChange={e => setNewManufacturer(e.target.value)}
                  className="w-full mt-1 bg-solar-navy-card border border-solar-navy-border rounded-xl px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="text-slate-300">Model Number</label>
                <input
                  type="text"
                  required
                  value={newModelNumber}
                  onChange={e => setNewModelNumber(e.target.value)}
                  className="w-full mt-1 bg-solar-navy-card border border-solar-navy-border rounded-xl px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="text-slate-300">Rated STC Power (Watts)</label>
                <input
                  type="number"
                  required
                  value={newRatedPower}
                  onChange={e => setNewRatedPower(e.target.value)}
                  className="w-full mt-1 bg-solar-navy-card border border-solar-navy-border rounded-xl px-3 py-2 text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAddPanelModal(false)}
                  className="px-4 py-2 rounded-xl bg-solar-navy-light text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className={`px-4 py-2 rounded-xl text-white font-bold ${
                    saving ? 'bg-slate-600 cursor-not-allowed' : 'bg-solar-teal'
                  }`}
                >
                  {saving ? t('loading') : 'Save Asset'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
