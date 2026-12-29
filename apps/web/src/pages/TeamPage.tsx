import React, { useCallback, useEffect, useState } from 'react';
import { Users, UserPlus, Trash2, ShieldCheck, RefreshCw, Mail } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';
import { formatDate } from '../lib/format';

interface Member {
  userId: string;
  name: string;
  email: string;
  role: string;
  joinedAt: string;
}

interface Invitation {
  id: string;
  email: string;
  role: string;
  createdAt: string;
}

const ASSIGNABLE = ['ADMIN', 'ENGINEER', 'TECHNICIAN'];

const ROLE_LABEL: Record<string, string> = {
  OWNER: 'Owner',
  ADMIN: 'Admin',
  ENGINEER: 'Engineer',
  TECHNICIAN: 'Technician',
};

/**
 * The team page: who is in this company, what they may do, and how to add or remove
 * somebody. The server decides every permission; this page only hides what a role
 * cannot use.
 */
export const TeamPage: React.FC = () => {
  const { t } = useLanguage();
  const { token } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [orgName, setOrgName] = useState('');
  const [role, setRole] = useState<string>('');
  const [members, setMembers] = useState<Member[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('TECHNICIAN');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const canManage = role === 'OWNER' || role === 'ADMIN';
  const canGrantAdmin = role === 'OWNER';

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getOrg();
      setOrgName(data.organization.name);
      setRole(data.role);
      setMembers(data.members);
      setInvitations(data.invitations);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the team.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (token) load();
  }, [token, load]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    const result = await api.inviteMember(inviteEmail.trim(), inviteRole);
    setBusy(false);
    if (!result.ok) {
      setError(result.error || 'The invitation was not created.');
      return;
    }
    setInviteEmail('');
    setNotice(result.message || t('teamInvited'));
    await load();
  };

  const handleRoleChange = async (userId: string, nextRole: string) => {
    setBusy(true);
    setError(null);
    const result = await api.updateMemberRole(userId, nextRole);
    setBusy(false);
    if (!result.ok) {
      setError(result.error || 'The role was not changed.');
      return;
    }
    await load();
  };

  const handleRemove = async (userId: string, name: string) => {
    setBusy(true);
    setError(null);
    const result = await api.removeMember(userId);
    setBusy(false);
    if (!result.ok) {
      setError(result.error || 'The member was not removed.');
      return;
    }
    setNotice(`${name} — ${t('teamRemoved')}`);
    await load();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="flex items-center gap-3 text-solar-teal">
import { Users, UserPlus, Trash2, ShieldCheck, RefreshCw, Mail } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';
import { formatDate } from '../lib/format';

interface Member {
  userId: string;
  name: string;
  email: string;
  role: string;
  joinedAt: string;
}

interface Invitation {
  id: string;
  email: string;
  role: string;
  createdAt: string;
}

const ASSIGNABLE = ['ADMIN', 'ENGINEER', 'TECHNICIAN'];

const ROLE_LABEL: Record<string, string> = {
  OWNER: 'Owner',
  ADMIN: 'Admin',
  ENGINEER: 'Engineer',
  TECHNICIAN: 'Technician',
};

/**
 * The team page: who is in this company, what they may do, and how to add or remove
 * somebody. The server decides every permission; this page only hides what a role
 * cannot use.
 */
export const TeamPage: React.FC = () => {
  const { t, locale } = useLanguage();
  const { token } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [orgName, setOrgName] = useState('');
  const [role, setRole] = useState<string>('');
  const [members, setMembers] = useState<Member[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('TECHNICIAN');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [inviteLink, setInviteLink] = useState<string | null>(null);

  const canManage = role === 'OWNER' || role === 'ADMIN';
  const canGrantAdmin = role === 'OWNER';

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getOrg();
      setOrgName(data.organization.name);
      setRole(data.role);
      setMembers(data.members);
      setInvitations(data.invitations);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the team.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (token) load();
  }, [token, load]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    const result = await api.inviteMember(inviteEmail.trim(), inviteRole);
    setBusy(false);
    if (!result.ok) {
      setError(result.error || 'The invitation was not created.');
      return;
    }
    setInviteEmail('');
    setInviteLink(result.inviteUrl || null);
    setNotice(result.message || t('teamInvited'));
    await load();
  };

  const handleRoleChange = async (userId: string, nextRole: string) => {
    setBusy(true);
    setError(null);
    const result = await api.updateMemberRole(userId, nextRole);
    setBusy(false);
    if (!result.ok) {
      setError(result.error || 'The role was not changed.');
      return;
    }
    await load();
  };

  const handleRemove = async (userId: string, name: string) => {
    setBusy(true);
    setError(null);
    const result = await api.removeMember(userId);
    setBusy(false);
    if (!result.ok) {
      setError(result.error || 'The member was not removed.');
      return;
    }
    setNotice(`${name} — ${t('teamRemoved')}`);
    await load();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="flex items-center gap-3 text-solar-teal">
          <RefreshCw className="w-6 h-6 animate-spin" />
          <span className="font-semibold">{t('loading')}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-solar-navy-border/80">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight flex items-center gap-2">
            <Users className="w-6 h-6 text-solar-teal" />
            {t('teamTitle')}
          </h1>
          <p className="text-sm text-slate-400 mt-1 max-w-2xl">{t('teamSubtitle')}</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="px-3 py-2 rounded-xl bg-solar-navy-light border border-solar-navy-border">
            <p className="text-[10px] uppercase tracking-wider text-slate-400">{t('orgLabel')}</p>
            <p className="text-sm font-bold text-white">{orgName}</p>
          </div>
          <div className="px-3 py-2 rounded-xl bg-solar-teal/10 border border-solar-teal/30">
            <p className="text-[10px] uppercase tracking-wider text-slate-400">{t('teamYourRole')}</p>
            <p className="text-sm font-bold text-solar-teal">{ROLE_LABEL[role] || role}</p>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200 text-sm">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-200 text-sm">
          {notice}
        </div>
      )}
      {inviteLink && (
        <div className="p-4 rounded-xl bg-solar-teal/10 border border-solar-teal/40 text-sm space-y-2">
          <div className="font-semibold text-white flex items-center gap-2">
            <Mail className="w-4 h-4 text-solar-teal" />
            {locale === 'ar' ? 'ابعت اللينك ده للشخص' : 'Send this link to the person'}
          </div>
          <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
            <input
              readOnly
              value={inviteLink}
              dir="ltr"
              onFocus={event => event.currentTarget.select()}
              className="flex-1 bg-solar-navy-deep border border-solar-navy-border rounded-lg px-3 py-2 text-slate-200 font-mono text-xs"
            />
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(inviteLink);
                setNotice(locale === 'ar' ? 'اتنسخ' : 'Link copied');
              }}
              className="px-3 py-2 rounded-lg bg-solar-teal text-slate-950 font-semibold text-xs"
            >
              {locale === 'ar' ? 'انسخ' : 'Copy'}
            </button>
          </div>
          <p className="text-xs text-slate-400">
            {locale === 'ar'
              ? 'اللينك بيشتغل مرة واحدة وبينتهي بعد ٧ أيام. لو ضاع، اعمل دعوة جديدة.'
              : 'The link works once and expires in 7 days. If it is lost, invite again for a fresh one.'}
          </p>
        </div>
      )}

      <div className="glass-panel rounded-2xl p-6 border border-solar-navy-border space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-white text-base">{t('teamMembers')}</h3>
          <span className="text-xs text-slate-400">
            {members.length} {t('teamCount')}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-start">
            <thead className="text-[11px] uppercase tracking-wider text-slate-400 bg-solar-navy-deep/60 border-b border-solar-navy-border">
              <tr>
                <th className="px-4 py-3">{t('teamName')}</th>
                <th className="px-4 py-3">{t('teamEmail')}</th>
                <th className="px-4 py-3">{t('teamRole')}</th>
                <th className="px-4 py-3">{t('teamJoined')}</th>
                <th className="px-4 py-3 text-end">{t('actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-solar-navy-border/40">
              {members.map(member => {
                const editable =
                  canManage &&
                  member.role !== 'OWNER' &&
                  (role === 'OWNER' || member.role !== 'ADMIN');
                return (
                  <tr key={member.userId}>
                    <td className="px-4 py-3.5 font-semibold text-white">{member.name}</td>
                    <td className="px-4 py-3.5 text-slate-300 font-mono" dir="ltr">
                      {member.email}
                    </td>
                    <td className="px-4 py-3.5">
                      {editable ? (
                        <select
                          value={member.role}
                          disabled={busy}
                          onChange={e => handleRoleChange(member.userId, e.target.value)}
                          className="bg-solar-navy-card border border-solar-navy-border rounded-lg px-2 py-1 text-white text-xs"
                        >
                          {ASSIGNABLE.filter(r => r !== 'ADMIN' || canGrantAdmin).map(r => (
                            <option key={r} value={r}>
                              {ROLE_LABEL[r]}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-solar-teal/15 text-solar-teal">
                          <ShieldCheck className="w-3 h-3" />
                          {ROLE_LABEL[member.role] || member.role}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-slate-400">{formatDate(member.joinedAt)}</td>
                    <td className="px-4 py-3.5 text-end">
                      {editable && (
                        <button
                          onClick={() => handleRemove(member.userId, member.name)}
                          disabled={busy}
                          className="inline-flex items-center gap-1 text-rose-300 hover:text-rose-200 font-semibold"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          {t('teamRemove')}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {canManage && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="glass-panel rounded-2xl p-6 border border-solar-navy-border space-y-4">
            <h3 className="font-bold text-white text-base flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-solar-teal" />
              {t('teamInvite')}
            </h3>
            <form onSubmit={handleInvite} className="space-y-3 text-xs">
              <div>
                <label className="text-slate-300" htmlFor="invite-email">
                  {t('teamEmail')}
                </label>
                <input
                  id="invite-email"
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={e => setInviteEmail(e.target.value)}
                  placeholder="engineer@company.com"
                  dir="ltr"
                  className="w-full mt-1 bg-solar-navy-card border border-solar-navy-border rounded-xl px-3 py-2 text-white font-mono"
                />
              </div>
              <div>
                <label className="text-slate-300" htmlFor="invite-role">
                  {t('teamRole')}
                </label>
                <select
                  id="invite-role"
                  value={inviteRole}
                  onChange={e => setInviteRole(e.target.value)}
                  className="w-full mt-1 bg-solar-navy-card border border-solar-navy-border rounded-xl px-3 py-2 text-white"
                >
                  {ASSIGNABLE.filter(r => r !== 'ADMIN' || canGrantAdmin).map(r => (
                    <option key={r} value={r}>
                      {ROLE_LABEL[r]}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2 rounded-xl bg-solar-teal hover:bg-solar-teal-hover text-white font-bold disabled:bg-slate-600"
              >
                {busy ? t('loading') : t('teamInviteButton')}
              </button>
              <p className="text-[11px] text-slate-500 leading-relaxed">{t('teamInviteNote')}</p>
            </form>
          </div>

          <div className="glass-panel rounded-2xl p-6 border border-solar-navy-border space-y-3">
            <h3 className="font-bold text-white text-base flex items-center gap-2">
              <Mail className="w-4 h-4 text-solar-amber" />
              {t('teamPending')}
            </h3>
            {invitations.length === 0 ? (
              <p className="text-xs text-slate-400">{t('teamPendingEmpty')}</p>
            ) : (
              <ul className="space-y-2 text-xs">
                {invitations.map(inv => (
                  <li
                    key={inv.id}
                    className="p-2.5 rounded-xl bg-solar-navy-deep border border-solar-navy-border/60 flex items-center justify-between gap-2"
                  >
                    <span className="font-mono text-white" dir="ltr">
                      {inv.email}
                    </span>
                    <span className="text-slate-400">{ROLE_LABEL[inv.role] || inv.role}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {!canManage && (
        <p className="text-xs text-slate-400">{t('teamOwnerOnly')}</p>
      )}
    </div>
  );
};
