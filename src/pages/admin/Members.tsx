import React, { useState, useEffect } from 'react';
import { 
  Users, 
  Search, 
  UserMinus, 
  Building, 
  Trash2, 
  AlertTriangle, 
  Loader2, 
  CheckCircle,
  HelpCircle,
  Shield,
  Crown
} from 'lucide-react';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';

interface Member {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  role: string;
  building_name: string;
  flat_number: string;
  created_at: string;
}

export default function Members() {
  const { user: currentUser } = useAuth();
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  
  // Search state
  const [searchTerm, setSearchTerm] = useState('');

  // Manual removal form state
  const [formBuilding, setFormBuilding] = useState('');
  const [formFlat, setFormFlat] = useState('');
  const [isRemovingManual, setIsRemovingManual] = useState(false);

  // Role updating state
  const [updatingRole, setUpdatingRole] = useState<number | null>(null);

  // Confirmation modal/popup state
  const [confirmMember, setConfirmMember] = useState<Member | null>(null);
  const [isRemovingList, setIsRemovingList] = useState(false);

  const handleRoleChange = async (memberId: number, currentRole: string) => {
    let newRole = 'admin';
    if (currentRole === 'admin') newRole = 'resident';
    else if (currentRole === 'pending') newRole = 'resident';
    
    setError('');
    setSuccess('');
    setUpdatingRole(memberId);

    try {
      const response = await api.put(`/admin/members/${memberId}/role`, { role: newRole });
      if (currentUser && currentUser.id === memberId) {
        window.location.href = '/complaints';
        return;
      }
      setSuccess(response.data.message || 'Member role updated successfully.');
      fetchMembers();
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Failed to update member role.');
    } finally {
      setUpdatingRole(null);
    }
  };

  const fetchMembers = async () => {
    setLoading(true);
    try {
      const res = await api.get('/admin/members');
      setMembers(res.data);
    } catch (err: any) {
      console.error(err);
      setError('Failed to fetch society members.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMembers();
  }, []);

  const handleManualRemove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formBuilding || !formFlat) {
      setError('Please fill in both building name and flat number.');
      return;
    }

    setError('');
    setSuccess('');
    setIsRemovingManual(true);

    try {
      const response = await api.delete('/admin/members', {
        params: {
          building_name: formBuilding,
          flat_number: formFlat
        }
      });
      setSuccess(response.data.message || 'Member removed successfully.');
      setFormBuilding('');
      setFormFlat('');
      fetchMembers();
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Failed to remove member. Verify details and try again.');
    } finally {
      setIsRemovingManual(false);
    }
  };

  const handleListRemove = async () => {
    if (!confirmMember) return;

    setError('');
    setSuccess('');
    setIsRemovingList(true);

    try {
      const response = await api.delete('/admin/members', {
        params: {
          building_name: confirmMember.building_name,
          flat_number: confirmMember.flat_number
        }
      });
      setSuccess(response.data.message || 'Member removed successfully.');
      setConfirmMember(null);
      fetchMembers();
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Failed to remove member.');
    } finally {
      setIsRemovingList(false);
    }
  };

  const filteredMembers = members.filter(member => {
    const searchString = `${member.first_name} ${member.last_name} ${member.email} ${member.building_name} ${member.flat_number}`.toLowerCase();
    return searchString.includes(searchTerm.toLowerCase());
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-display font-bold text-gray-900">Society Members Directory</h2>
        <p className="text-sm text-gray-500 mt-1">Manage society residents and remove members who have left.</p>
      </div>

      {/* Alerts */}
      {error && (
        <div className="rounded-lg bg-red-50 p-4 border border-red-200 flex items-start space-x-3">
          <AlertTriangle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
          <div className="text-sm font-medium text-red-800">{error}</div>
        </div>
      )}

      {success && (
        <div className="rounded-lg bg-green-50 p-4 border border-green-200 flex items-start space-x-3">
          <CheckCircle className="h-5 w-5 text-green-600 flex-shrink-0 mt-0.5" />
          <div className="text-sm font-medium text-green-800">{success}</div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Remove Member Form */}
        <div className="lg:col-span-1 space-y-6">
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
            <div className="flex items-center space-x-3 border-b border-gray-100 pb-4 mb-4">
              <div className="p-2 bg-red-50 rounded-lg text-red-600">
                <UserMinus className="h-5 w-5" />
              </div>
              <h3 className="text-lg font-semibold text-gray-900">Remove by Flat Info</h3>
            </div>
            
            <p className="text-xs text-gray-500 mb-4 leading-relaxed">
              Quickly remove any member who has vacated their flat by specifying their exact building and flat details.
            </p>

            <form onSubmit={handleManualRemove} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider" htmlFor="manualBuilding">
                  Building Name / Tower
                </label>
                <div className="relative mt-1">
                  <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-gray-400">
                    <Building className="h-4 w-4" />
                  </span>
                  <input
                    id="manualBuilding"
                    type="text"
                    required
                    value={formBuilding}
                    onChange={(e) => setFormBuilding(e.target.value)}
                    placeholder="e.g. Tower A"
                    className="block w-full rounded-lg border border-gray-300 pl-10 pr-4 py-2 text-sm shadow-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500 focus:ring-opacity-50"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider" htmlFor="manualFlat">
                  Flat Number
                </label>
                <input
                  id="manualFlat"
                  type="text"
                  required
                  value={formFlat}
                  onChange={(e) => setFormFlat(e.target.value)}
                  placeholder="e.g. 101"
                  className="block w-full mt-1 rounded-lg border border-gray-300 px-4 py-2 text-sm shadow-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500 focus:ring-opacity-50"
                />
              </div>

              <button
                type="submit"
                disabled={isRemovingManual}
                className="w-full inline-flex items-center justify-center rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-red-500 transition duration-150 disabled:opacity-50 mt-2"
              >
                {isRemovingManual ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    Removing...
                  </>
                ) : (
                  <>
                    <UserMinus className="h-4 w-4 mr-2" />
                    Remove Member
                  </>
                )}
              </button>
            </form>
          </div>
        </div>

        {/* Right Column: Member Directory */}
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-gray-100 pb-4 mb-6">
              <div className="flex items-center space-x-3">
                <div className="p-2 bg-indigo-50 rounded-lg text-indigo-600">
                  <Users className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-semibold text-gray-900">Resident Directory</h3>
              </div>
              <div className="relative max-w-xs w-full">
                <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-gray-400">
                  <Search className="h-4 w-4" />
                </span>
                <input
                  type="text"
                  placeholder="Search by name, flat, email..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="block w-full rounded-lg border border-gray-300 pl-10 pr-4 py-1.5 text-xs shadow-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500 focus:ring-opacity-50"
                />
              </div>
            </div>

            {loading ? (
              <div className="flex justify-center items-center py-12">
                <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
              </div>
            ) : filteredMembers.length === 0 ? (
              <div className="text-center py-12 bg-gray-50 rounded-lg border border-dashed border-gray-200">
                <Users className="mx-auto h-10 w-10 text-gray-400 mb-2" />
                <p className="text-sm font-medium text-gray-900">No members found</p>
                <p className="text-xs text-gray-500 mt-1">Try adjusting your search query or registering new residents.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead>
                    <tr>
                      <th className="px-4 py-3 bg-gray-50 text-left text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Resident</th>
                      <th className="px-4 py-3 bg-gray-50 text-left text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Flat Details</th>
                      <th className="px-4 py-3 bg-gray-50 text-left text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Role</th>
                      <th className="px-4 py-3 bg-gray-50 text-left text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Registered</th>
                      <th className="px-4 py-3 bg-gray-50 text-right text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {filteredMembers.map((member) => (
                      <tr key={member.id} className="hover:bg-gray-50 transition">
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="flex items-center">
                            <div className="h-8 w-8 rounded-full bg-indigo-50 text-indigo-700 flex items-center justify-center font-bold text-xs uppercase mr-3">
                              {member.first_name[0]}{member.last_name[0]}
                            </div>
                            <div>
                              <div className="text-sm font-semibold text-gray-900">{member.first_name} {member.last_name}</div>
                              <div className="text-xs text-gray-500">{member.email}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          {member.building_name && member.flat_number ? (
                            <span className="inline-flex items-center px-2.5 py-1.5 rounded-md text-xs font-medium bg-gray-100 text-gray-800">
                              <Building className="h-3 w-3 mr-1.5 text-gray-500" />
                              {member.building_name} - {member.flat_number}
                            </span>
                          ) : (
                            <span className="text-xs text-gray-400 italic">No flat details (Admin)</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          {member.role === 'admin' ? (
                            <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                              <Crown className="h-3 w-3 mr-1 text-amber-500" />
                              Admin
                            </span>
                          ) : member.role === 'pending' ? (
                            <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-yellow-50 text-yellow-800 border border-yellow-200">
                              <Loader2 className="h-3 w-3 mr-1 text-yellow-500 animate-spin" />
                              Pending
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-slate-100 text-slate-800 border border-slate-200">
                              <Users className="h-3 w-3 mr-1 text-slate-500" />
                              Resident
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap text-xs text-gray-500">
                          {new Date(member.created_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap text-right text-xs space-x-2">
                          <button
                            onClick={() => handleRoleChange(member.id, member.role)}
                            disabled={updatingRole === member.id}
                            className={`inline-flex items-center font-semibold px-2.5 py-1.5 rounded-lg border transition ${
                              member.role === 'admin'
                                ? 'text-amber-700 bg-amber-50 border-amber-200 hover:bg-amber-100'
                                : member.role === 'pending'
                                ? 'text-emerald-700 bg-emerald-50 border-emerald-200 hover:bg-emerald-100'
                                : 'text-indigo-700 bg-indigo-50 border-indigo-200 hover:bg-indigo-100'
                            } disabled:opacity-50`}
                          >
                            {updatingRole === member.id ? (
                              <Loader2 className="h-3 w-3 animate-spin mr-1" />
                            ) : member.role === 'admin' ? (
                              <>
                                <Shield className="h-3 w-3 mr-1" />
                                {currentUser && currentUser.id === member.id ? 'Leave Admin' : 'Make Resident'}
                              </>
                            ) : member.role === 'pending' ? (
                              <>
                                <Shield className="h-3 w-3 mr-1" />
                                Approve
                              </>
                            ) : (
                              <>
                                <Crown className="h-3 w-3 mr-1" />
                                Make Admin
                              </>
                            )}
                          </button>

                          {currentUser && currentUser.id !== member.id && (
                            <button
                              onClick={() => setConfirmMember(member)}
                              className="inline-flex items-center text-red-600 hover:text-red-900 font-semibold hover:bg-red-50 px-2.5 py-1.5 rounded-lg border border-transparent hover:border-red-200 transition"
                            >
                              <Trash2 className="h-3.5 w-3.5 mr-1" />
                              Remove
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Confirmation Modal */}
      {confirmMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-gray-900/50 backdrop-blur-sm transition-opacity" onClick={() => setConfirmMember(null)} />
          
          <div className="relative bg-white rounded-xl shadow-xl max-w-md w-full p-6 border border-gray-100 overflow-hidden">
            <div className="flex items-center space-x-3 text-red-600 mb-4">
              <div className="p-2 bg-red-50 rounded-lg">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <h3 className="text-lg font-bold text-gray-900">Remove Member Account</h3>
            </div>
            
            <div className="space-y-3 mb-6">
              <p className="text-sm text-gray-600">
                Are you sure you want to remove <strong>{confirmMember.first_name} {confirmMember.last_name}</strong>?
              </p>
              <div className="bg-amber-50 rounded-lg p-3.5 border border-amber-200 text-xs text-amber-800 leading-relaxed space-y-1.5">
                <p className="font-semibold">⚠️ What happens when you remove a member:</p>
                <ul className="list-disc pl-4 space-y-1">
                  <li>Their account will be immediately de-registered.</li>
                  <li>All of their complaints and attachments are permanently deleted.</li>
                  <li>An automatic email notification will be sent to the resident informing them.</li>
                </ul>
              </div>
            </div>

            <div className="flex justify-end space-x-3">
              <button
                type="button"
                onClick={() => setConfirmMember(null)}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 bg-white hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isRemovingList}
                onClick={handleListRemove}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-red-500 disabled:opacity-50 flex items-center"
              >
                {isRemovingList ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                    Removing...
                  </>
                ) : (
                  'Confirm Removal'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
