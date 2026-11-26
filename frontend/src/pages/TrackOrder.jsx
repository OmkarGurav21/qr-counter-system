import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getOrderStatus, getSettings } from '../services/api';
import TokenTrackerCard from '../components/TokenTrackerCard';

function TrackOrder() {
  const { orderId } = useParams();
  const navigate = useNavigate();
  const [order, setOrder] = useState(null);
  const [cafeName, setCafeName] = useState('Garix Brew & Bite');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    Promise.all([getOrderStatus(orderId), getSettings().catch(() => null)])
      .then(([orderData, settingsData]) => {
        setOrder(orderData.order);
        if (settingsData?.cafe_name) setCafeName(settingsData.cafe_name);
      })
      .catch(() => setError('Order not found.'))
      .finally(() => setLoading(false));
  }, [orderId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] flex items-center justify-center">
        <div className="w-9 h-9 border-4 border-orange-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] flex items-center justify-center p-6">
        <div className="bg-white rounded-3xl p-8 text-center max-w-sm shadow-sm border border-stone-200">
          <p className="text-stone-700 font-medium mb-4">{error || 'Order not found'}</p>
          <button
            onClick={() => navigate('/menu')}
            className="px-6 py-3 rounded-2xl bg-orange-500 text-white font-semibold text-sm"
          >
            Back to Menu
          </button>
        </div>
      </div>
    );
  }

  return (
    <TokenTrackerCard
      initialOrder={order}
      cafeName={cafeName}
      onNewOrder={() => navigate('/menu')}
    />
  );
}

export default TrackOrder;
