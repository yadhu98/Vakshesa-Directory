import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Feather } from 'feather-icons-react';
import { api, adminService, getCurrentUser, isAdminUser } from '../services/api';
import FamilyRelationshipsPanel from '../components/FamilyRelationshipsPanel';
import AppHeader from '../components/AppHeader';

const styles = {
  container: { background: 'var(--canvas)', minHeight: '100dvh' },
  scroll: { maxWidth: 480, margin: '0 auto', padding: 0 },
  loading: { display: 'flex', justifyContent: 'center', alignItems: 'center', height: '60vh' },
  headerCard: {
    background: 'var(--ink)', color: 'var(--paper)', padding: 24, textAlign: 'center', borderBottomLeftRadius: 24, borderBottomRightRadius: 24,
  },
  avatar: {
    width: 80, height: 80, borderRadius: '50%', background: 'var(--paper)', color: 'var(--ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 32, fontWeight: 600, margin: '0 auto 16px',
  },
  name: { fontSize: 24, fontWeight: 700, marginBottom: 4 },
  email: { fontSize: 14, marginBottom: 12 },
  badge: { display: 'inline-block', background: 'var(--paper)', color: 'var(--ink)', padding: '6px 12px', borderRadius: 12, border: '1px solid var(--line)', fontSize: 12, fontWeight: 600 },
  statsGrid: { display: 'flex', gap: 12, padding: 16 },
  statCard: { flex: 1, background: 'var(--subtle)', padding: 20, borderRadius: 12, alignItems: 'center', border: '1px solid var(--line)', textAlign: 'center' },
  statValue: { fontSize: 28, fontWeight: 700, color: 'var(--ink)', marginBottom: 4 },
  statLabel: { fontSize: 14, color: 'var(--muted)' },
  section: { background: 'var(--paper)', margin: '16px', marginBottom: 16, padding: 16, borderRadius: 12, border: '1px solid var(--line)' },
  sectionTitle: { fontSize: 18, fontWeight: 600, color: 'var(--ink)', marginBottom: 16 },
  infoRow: { marginBottom: 12 },
  infoLabel: { fontSize: 12, color: 'var(--muted)', marginBottom: 4, fontWeight: 500 },
  infoValue: { fontSize: 15, color: 'var(--ink)' },
  infoValueMultiline: { lineHeight: '22px' },
  editButton: { background: 'var(--ink)', color: 'var(--paper)', margin: '16px', padding: 16, borderRadius: 12, textAlign: 'center', fontWeight: 600, fontSize: 16, cursor: 'pointer' },
};

const InfoRow = ({ label, value, multiline }: { label: string; value: any; multiline?: boolean }) => (
  <div style={styles.infoRow}>
    <div style={styles.infoLabel}>{label}</div>
    <div style={{ ...styles.infoValue, ...(multiline ? styles.infoValueMultiline : {}) }}>
      {value === undefined || value === null || value === '' ? 'Not shared' : value}
    </div>
  </div>
);

const EnhancedProfileScreen = () => {
  const { userId } = useParams<{ userId: string }>();
  const navigate = useNavigate();
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [savingRole, setSavingRole] = useState(false);
  const [resettingPassword, setResettingPassword] = useState(false);
  const [resetMessage, setResetMessage] = useState('');

  useEffect(() => {
    const loadProfile = async () => {
      setLoading(true);
      try {
        const userDataStr = localStorage.getItem('userData');
        const currentUser = userDataStr ? JSON.parse(userDataStr) : null;
        const targetUserId = userId || currentUser?._id;
        if (!targetUserId) return;
        const profileRes = await api.get(`/users/${targetUserId}`);
        const userData = profileRes.data.user || profileRes.data;
        // Family name
        let familyName = 'Unknown';
        try {
          const familiesRes = await api.get('/bulk/families');
          const families = familiesRes.data || [];
          const family = families.find((f: any) => f._id === userData.familyId);
          if (family) familyName = family.name;
        } catch {}
        // Tokens and points
        let tokenBalance = 0, totalPoints = 0;
        try {
          const tokenRes = await api.get('/tokens/balance', { params: { userId: targetUserId } });
          tokenBalance = tokenRes.data.balance || 0;
        } catch {}
        try {
          const pointsRes = await api.get(`/points/user/${targetUserId}`);
          totalPoints = pointsRes.data.totalPoints || 0;
        } catch {}
        setProfile({ ...userData, familyName, tokenBalance, totalPoints });
      } catch {
        setProfile(null);
      } finally {
        setLoading(false);
      }
    };
    loadProfile();
  }, [userId]);

  if (loading) return <div style={styles.loading}><span>Loading...</span></div>;
  if (!profile) return <div style={styles.loading}><span>Profile not found</span></div>;
  
  const isOwnProfile = () => {
    const userDataStr = localStorage.getItem('userData');
    const currentUser = userDataStr ? JSON.parse(userDataStr) : null;
    return currentUser?._id === profile._id;
  };

  const canManageAdmin = isAdminUser(getCurrentUser()) && !isOwnProfile();

  const handleResetPassword = async () => {
    if (!profile?._id) return;
    const fullName = `${profile.firstName || ''} ${profile.lastName || ''}`.trim() || 'this member';
    if (!window.confirm(`Reset ${fullName}'s password to Password123? They will need to log in with the new password.`)) return;
    setResettingPassword(true);
    setResetMessage('');
    try {
      await adminService.resetMemberPassword(profile._id);
      setResetMessage('Password has been reset to Password123');
    } catch (err: any) {
      setResetMessage(err?.response?.data?.message || 'Could not reset password');
    } finally {
      setResettingPassword(false);
    }
  };

  const toggleAdminRole = async () => {
    const nextRole: 'admin' | 'user' = profile.role === 'admin' ? 'user' : 'admin';
    const name = `${profile.firstName || ''} ${profile.lastName || ''}`.trim() || 'this member';
    const message = nextRole === 'admin'
      ? `Make ${name} a family admin? They will be able to approve members and manage admin access.`
      : `Remove admin access from ${name}?`;
    if (!window.confirm(message)) return;
    setSavingRole(true);
    try {
      await adminService.setMemberRole(profile._id, nextRole);
      setProfile((prev: any) => ({ ...prev, role: nextRole }));
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Could not change admin access');
    } finally {
      setSavingRole(false);
    }
  };

  return (
    <div style={styles.container}>
      <AppHeader 
        title={isOwnProfile() ? "My Profile" : "Profile"} 
        showBackButton={true}
        onBack={() => navigate(-1)}
      />
      <div style={styles.headerCard as React.CSSProperties}>
        <div style={styles.avatar}>{profile.firstName?.[0]}{profile.lastName?.[0]}</div>
        <div style={styles.name}>{profile.firstName} {profile.lastName}</div>
        {profile.email ? <div style={styles.email}>{profile.email}</div> : <div style={styles.email}>Email not shared</div>}
        <div><span style={styles.badge}>{profile.house || 'No House'}</span></div>
      </div>
      <div style={styles.statsGrid}>
        <div style={styles.statCard as React.CSSProperties}>
          <Feather name="credit-card" size={24} />
          <div style={styles.statValue}>{profile.tokenBalance || 0}</div>
          <div style={styles.statLabel}>Tokens</div>
        </div>
        <div style={styles.statCard as React.CSSProperties}>
          <Feather name="star" size={24} />
          <div style={styles.statValue}>{profile.totalPoints || 0}</div>
          <div style={styles.statLabel}>Points</div>
        </div>
      </div>
      {canManageAdmin && (
        <div style={styles.section}>
          <div style={styles.sectionTitle}>Access</div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <div>
              <div style={{ fontSize: 15, color: 'var(--ink)', fontWeight: 500 }}>Family admin</div>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                Admins can approve member requests and manage other admins.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={profile.role === 'admin'}
              aria-label="Toggle family admin"
              onClick={toggleAdminRole}
              disabled={savingRole}
              style={{
                width: 52,
                height: 30,
                borderRadius: 15,
                border: 'none',
                padding: 3,
                background: profile.role === 'admin' ? 'var(--success)' : 'var(--line-strong)',
                cursor: savingRole ? 'not-allowed' : 'pointer',
                opacity: savingRole ? 0.6 : 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: profile.role === 'admin' ? 'flex-end' : 'flex-start',
                flexShrink: 0,
                transition: 'background 0.2s',
              }}
            >
              <span style={{ width: 24, height: 24, borderRadius: '50%', background: 'var(--paper)', display: 'block', boxShadow: '0 1px 3px rgba(0,0,0,0.3)' }} />
            </button>
          </div>
          <div style={{ fontSize: 12, color: 'var(--gray-400)', marginTop: 10 }}>
            {profile.role === 'admin' ? 'This member is currently an admin.' : 'This member is a regular member.'}
          </div>
        </div>
      )}
      {canManageAdmin && (
        <div style={styles.section}>
          <div style={styles.sectionTitle}>Admin Actions</div>
          <div style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 12 }}>
            Resetting signs this member out of all devices. Share the new temporary password with them directly.
          </div>
          <button
            type="button"
            onClick={handleResetPassword}
            disabled={resettingPassword}
            style={{
              width: '100%',
              background: resettingPassword ? 'var(--gray-400)' : 'var(--danger)',
              color: 'var(--paper)',
              border: 'none',
              borderRadius: 12,
              padding: '14px 16px',
              fontWeight: 600,
              fontSize: 15,
              cursor: resettingPassword ? 'not-allowed' : 'pointer',
            }}
          >
            {resettingPassword ? 'Resetting...' : 'Reset password to Password123'}
          </button>
          {resetMessage && (
            <div style={{ fontSize: 13, marginTop: 10, color: resetMessage.startsWith('Password has been reset') ? 'var(--success)' : 'var(--danger)' }}>
              {resetMessage}
            </div>
          )}
        </div>
      )}
      <FamilyRelationshipsPanel profile={profile} canEdit={isOwnProfile() || isAdminUser(getCurrentUser())} />
      <div style={styles.section}>
        <div style={styles.sectionTitle}>Personal Information</div>
        <InfoRow label="Full Name" value={`${profile.firstName} ${profile.lastName}`} />
        <InfoRow label="Email" value={profile.email} />
        {profile.phone && <InfoRow label="Phone" value={profile.phone} />}
        {profile.gender && <InfoRow label="Gender" value={profile.gender} />}
        {profile.profession && <InfoRow label="Profession" value={profile.profession} />}
        {profile.address && <InfoRow label="Address" value={profile.address} multiline />}
        <InfoRow label="Status" value={profile.isAlive !== false ? 'Active' : 'Inactive'} />
      </div>
      <div style={styles.section}>
        <div style={styles.sectionTitle}>Family Information</div>
        <InfoRow label="Family ID" value={profile.familyId} />
        <InfoRow label="Family Name" value={profile.familyName || 'Unknown'} />
        <InfoRow label="House" value={profile.house || 'Not assigned'} />
        {profile.fatherId && <InfoRow label="Father ID" value={profile.fatherId} />}
        {profile.motherId && <InfoRow label="Mother ID" value={profile.motherId} />}
        {profile.spouseId && <InfoRow label="Spouse ID" value={profile.spouseId} />}
        {profile.children && profile.children.length > 0 && (
          <InfoRow label="Children" value={`${profile.children.length} children`} />
        )}
      </div>
      <div style={styles.section}>
        <div style={styles.sectionTitle}>Account Information</div>
        <InfoRow label="User ID" value={profile._id} />
        <InfoRow label="Role" value={profile.role} />
        {profile.createdAt && (
          <InfoRow label="Member Since" value={new Date(profile.createdAt).toLocaleDateString()} />
        )}
      </div>
      {isOwnProfile() && (
        <div 
          style={styles.editButton as React.CSSProperties} 
          onClick={() => navigate('/edit-profile')}
        >
          Edit Profile
        </div>
      )}
    </div>
  );
};

export default EnhancedProfileScreen;
