import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';

const SkillExchangeTab = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('dashboard');
  const [wallet, setWallet] = useState(null);
  const [exchanges, setExchanges] = useState([]);
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);

  // Fetch wallet and exchanges on mount
  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [walletRes, exchangesRes] = await Promise.all([
        api.get('/exchange/wallet'),
        api.get('/exchange/requests')
      ]);
      
      setWallet(walletRes.data.data);
      setExchanges(exchangesRes.data.data.requests);
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  };

  const tabs = [
    { id: 'dashboard', label: 'Dashboard', icon: '📊' },
    { id: 'browse', label: 'Browse Skills', icon: '🔍' },
    { id: 'requests', label: 'My Requests', icon: '📬' },
    { id: 'history', label: 'History', icon: '📜' },
    { id: 'wallet', label: 'Wallet', icon: '💰' }
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Skill Exchange</h1>
          <p className="text-gray-600 mt-1">Trade skills, learn together, grow together</p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-lg font-medium transition-colors flex items-center gap-2"
        >
          <span>+</span>
          Create Exchange
        </button>
      </div>

      {/* Wallet Summary Card */}
      {wallet && (
        <div className="bg-gradient-to-r from-blue-500 to-purple-600 rounded-xl p-6 text-white mb-8">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            <div>
              <p className="text-blue-100 text-sm">Available Balance</p>
              <p className="text-3xl font-bold">{wallet.balance} Coins</p>
            </div>
            <div>
              <p className="text-blue-100 text-sm">Locked in Exchanges</p>
              <p className="text-3xl font-bold">{wallet.lockedBalance} Coins</p>
            </div>
            <div>
              <p className="text-blue-100 text-sm">Lifetime Earned</p>
              <p className="text-3xl font-bold">{wallet.lifetimeEarned} Coins</p>
            </div>
            <div>
              <p className="text-blue-100 text-sm">Lifetime Spent</p>
              <p className="text-3xl font-bold">{wallet.lifetimeSpent} Coins</p>
            </div>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="border-b border-gray-200 mb-6">
        <nav className="-mb-px flex space-x-8 overflow-x-auto">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`
                whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm flex items-center gap-2
                ${
                  activeTab === tab.id
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }
              `}
            >
              <span>{tab.icon}</span>
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      {/* Tab Content */}
      <div className="mt-6">
        {activeTab === 'dashboard' && <DashboardTab exchanges={exchanges} />}
        {activeTab === 'browse' && <BrowseTab />}
        {activeTab === 'requests' && <RequestsTab exchanges={exchanges} />}
        {activeTab === 'history' && <HistoryTab />}
        {activeTab === 'wallet' && <WalletTab wallet={wallet} />}
      </div>

      {/* Create Exchange Modal */}
      {showCreateModal && (
        <CreateExchangeModal
          onClose={() => setShowCreateModal(false)}
          onSuccess={fetchData}
        />
      )}
    </div>
  );
};

// Dashboard Tab Component
const DashboardTab = ({ exchanges }) => {
  const pendingExchanges = exchanges.filter(e => e.status === 'PENDING' || e.status === 'ACCEPTED');
  const upcomingExchanges = exchanges.filter(e => e.status === 'SCHEDULED');

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Pending Exchanges */}
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
            <span>⏳</span> Pending Exchanges
          </h2>
          {pendingExchanges.length === 0 ? (
            <p className="text-gray-500 text-center py-8">No pending exchanges</p>
          ) : (
            <div className="space-y-4">
              {pendingExchanges.slice(0, 3).map(exchange => (
                <ExchangeCard key={exchange._id} exchange={exchange} compact />
              ))}
            </div>
          )}
        </div>

        {/* Upcoming Sessions */}
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
            <span>📅</span> Upcoming Sessions
          </h2>
          {upcomingExchanges.length === 0 ? (
            <p className="text-gray-500 text-center py-8">No upcoming sessions</p>
          ) : (
            <div className="space-y-4">
              {upcomingExchanges.slice(0, 3).map(exchange => (
                <ExchangeCard key={exchange._id} exchange={exchange} compact />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Quick Stats */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-semibold mb-4">Your Exchange Activity</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatCard label="Total Exchanges" value={exchanges.length} icon="🔄" />
          <StatCard 
            label="Completed" 
            value={exchanges.filter(e => e.status === 'COMPLETED').length} 
            icon="✅" 
          />
          <StatCard 
            label="In Progress" 
            value={exchanges.filter(e => e.status === 'IN_PROGRESS').length} 
            icon="🚀" 
          />
          <StatCard 
            label="Cancelled" 
            value={exchanges.filter(e => e.status === 'CANCELLED').length} 
            icon="❌" 
          />
        </div>
      </div>
    </div>
  );
};

// Browse Tab Component
const BrowseTab = () => {
  const [searchQuery, setSearchQuery] = useState('');
  const [skills, setSkills] = useState([]);

  return (
    <div>
      <div className="mb-6">
        <input
          type="text"
          placeholder="Search for skills to learn..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
        />
      </div>
      
      <div className="text-center py-12">
        <p className="text-gray-500">Browse and discover people who can teach you new skills</p>
        <p className="text-gray-400 text-sm mt-2">Feature coming soon - AI-powered matching</p>
      </div>
    </div>
  );
};

// Requests Tab Component
const RequestsTab = ({ exchanges }) => {
  const [filter, setFilter] = useState('all');

  const filteredExchanges = filter === 'all' 
    ? exchanges 
    : exchanges.filter(e => e.status.toLowerCase() === filter);

  return (
    <div>
      <div className="flex gap-2 mb-6 overflow-x-auto">
        {['all', 'pending', 'accepted', 'scheduled', 'completed', 'cancelled'].map(status => (
          <button
            key={status}
            onClick={() => setFilter(status)}
            className={`
              px-4 py-2 rounded-full text-sm font-medium capitalize whitespace-nowrap
              ${
                filter === status
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }
            `}
          >
            {status}
          </button>
        ))}
      </div>

      {filteredExchanges.length === 0 ? (
        <div className="text-center py-12">
          <p className="text-gray-500">No exchanges found</p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredExchanges.map(exchange => (
            <ExchangeCard key={exchange._id} exchange={exchange} />
          ))}
        </div>
      )}
    </div>
  );
};

// History Tab Component
const HistoryTab = () => {
  return (
    <div className="text-center py-12">
      <p className="text-gray-500">Your exchange history will appear here</p>
    </div>
  );
};

// Wallet Tab Component
const WalletTab = ({ wallet }) => {
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchTransactions = async () => {
      try {
        const res = await api.get('/exchange/wallet/transactions');
        setTransactions(res.data.data.transactions);
      } catch (error) {
        console.error('Error fetching transactions:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchTransactions();
  }, []);

  if (loading) {
    return <div className="text-center py-12">Loading transactions...</div>;
  }

  return (
    <div className="bg-white rounded-lg shadow">
      <div className="p-6 border-b">
        <h2 className="text-xl font-semibold">Transaction History</h2>
      </div>
      <div className="divide-y">
        {transactions.length === 0 ? (
          <p className="text-center py-8 text-gray-500">No transactions yet</p>
        ) : (
          transactions.map((tx, index) => (
            <div key={index} className="p-4 flex justify-between items-center hover:bg-gray-50">
              <div>
                <p className="font-medium">{tx.description}</p>
                <p className="text-sm text-gray-500">
                  {new Date(tx.timestamp).toLocaleDateString()}
                </p>
              </div>
              <span className={`font-semibold ${
                tx.type === 'EARN' || tx.type === 'UNLOCK' || tx.type === 'REFUND'
                  ? 'text-green-600'
                  : 'text-red-600'
              }`}>
                {tx.type === 'EARN' || tx.type === 'UNLOCK' || tx.type === 'REFUND' ? '+' : '-'}
                {tx.amount} coins
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

// Exchange Card Component
const ExchangeCard = ({ exchange, compact = false }) => {
  const statusColors = {
    PENDING: 'bg-yellow-100 text-yellow-800',
    ACCEPTED: 'bg-blue-100 text-blue-800',
    SCHEDULED: 'bg-purple-100 text-purple-800',
    IN_PROGRESS: 'bg-indigo-100 text-indigo-800',
    COMPLETED: 'bg-green-100 text-green-800',
    CANCELLED: 'bg-red-100 text-red-800',
    DISPUTED: 'bg-orange-100 text-orange-800'
  };

  if (compact) {
    return (
      <div className="border rounded-lg p-4 hover:shadow-md transition-shadow">
        <div className="flex justify-between items-start">
          <div>
            <p className="font-medium">{exchange.offeringSkill.title}</p>
            <p className="text-sm text-gray-500">
              ↔️ {exchange.requestingSkill.title}
            </p>
          </div>
          <span className={`px-2 py-1 rounded-full text-xs font-medium ${statusColors[exchange.status]}`}>
            {exchange.status}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="border rounded-lg p-6 hover:shadow-md transition-shadow">
      <div className="flex justify-between items-start mb-4">
        <div>
          <h3 className="text-lg font-semibold">{exchange.offeringSkill.title}</h3>
          <p className="text-gray-600">
            Teaching: {exchange.offeringSkill.title} ({exchange.offeringSkill.estimatedHours}h)
          </p>
          <p className="text-gray-600">
            Learning: {exchange.requestingSkill.title} ({exchange.requestingSkill.estimatedHours}h)
          </p>
        </div>
        <span className={`px-3 py-1 rounded-full text-sm font-medium ${statusColors[exchange.status]}`}>
          {exchange.status}
        </span>
      </div>
      
      <div className="grid grid-cols-2 gap-4 text-sm text-gray-600">
        <div>
          <span className="font-medium">Scheduled:</span>{' '}
          {exchange.scheduledTime 
            ? new Date(exchange.scheduledTime).toLocaleString()
            : 'Not scheduled'}
        </div>
        <div>
          <span className="font-medium">Coins Locked:</span> {exchange.coinValue}
        </div>
      </div>
    </div>
  );
};

// Stat Card Component
const StatCard = ({ label, value, icon }) => (
  <div className="bg-gray-50 rounded-lg p-4 text-center">
    <div className="text-2xl mb-2">{icon}</div>
    <p className="text-2xl font-bold text-gray-900">{value}</p>
    <p className="text-sm text-gray-600">{label}</p>
  </div>
);

// Create Exchange Modal Component
const CreateExchangeModal = ({ onClose, onSuccess }) => {
  const [formData, setFormData] = useState({
    providerId: '',
    offeringSkill: { skillId: '', title: '', estimatedHours: 1 },
    requestingSkill: { skillId: '', title: '', estimatedHours: 1 },
    coinValue: 5,
    proposedTime: '',
    durationMinutes: 60,
    mode: 'VIDEO'
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      await api.post('/exchange/request', formData);
      onSuccess();
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create exchange');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b">
          <h2 className="text-2xl font-bold">Create Skill Exchange</h2>
          <p className="text-gray-600 mt-1">Propose a skill swap with another user</p>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {error && (
            <div className="bg-red-50 text-red-700 p-4 rounded-lg">
              {error}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Select Provider (User ID)
            </label>
            <input
              type="text"
              required
              value={formData.providerId}
              onChange={(e) => setFormData({ ...formData, providerId: e.target.value })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              placeholder="Enter user ID"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                You Will Teach
              </label>
              <input
                type="text"
                required
                value={formData.offeringSkill.title}
                onChange={(e) => setFormData({ 
                  ...formData, 
                  offeringSkill: { ...formData.offeringSkill, title: e.target.value }
                })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                placeholder="e.g., Python Programming"
              />
              <input
                type="number"
                step="0.5"
                min="0.5"
                value={formData.offeringSkill.estimatedHours}
                onChange={(e) => setFormData({ 
                  ...formData, 
                  offeringSkill: { ...formData.offeringSkill, estimatedHours: parseFloat(e.target.value) }
                })}
                className="w-full mt-2 px-4 py-2 border border-gray-300 rounded-lg"
                placeholder="Estimated hours"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                You Want to Learn
              </label>
              <input
                type="text"
                required
                value={formData.requestingSkill.title}
                onChange={(e) => setFormData({ 
                  ...formData, 
                  requestingSkill: { ...formData.requestingSkill, title: e.target.value }
                })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                placeholder="e.g., Guitar Basics"
              />
              <input
                type="number"
                step="0.5"
                min="0.5"
                value={formData.requestingSkill.estimatedHours}
                onChange={(e) => setFormData({ 
                  ...formData, 
                  requestingSkill: { ...formData.requestingSkill, estimatedHours: parseFloat(e.target.value) }
                })}
                className="w-full mt-2 px-4 py-2 border border-gray-300 rounded-lg"
                placeholder="Estimated hours"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Coins to Lock (Each Party)
              </label>
              <input
                type="number"
                required
                min="1"
                value={formData.coinValue}
                onChange={(e) => setFormData({ ...formData, coinValue: parseInt(e.target.value) })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Proposed Time
              </label>
              <input
                type="datetime-local"
                required
                value={formData.proposedTime}
                onChange={(e) => setFormData({ ...formData, proposedTime: e.target.value })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Session Mode
            </label>
            <select
              value={formData.mode}
              onChange={(e) => setFormData({ ...formData, mode: e.target.value })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
            >
              <option value="VIDEO">Video Call</option>
              <option value="AUDIO">Audio Call</option>
              <option value="CHAT">Chat Only</option>
              <option value="IN_PERSON">In Person</option>
            </select>
          </div>

          <div className="flex gap-4 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-6 py-3 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              {loading ? 'Creating...' : 'Create Exchange'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default SkillExchangeTab;
