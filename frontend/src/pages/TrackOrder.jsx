import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getOrderStatus, getSettings } from '../services/api';
import { saveOrderToHistory } from '../services/orderHistory';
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
        if (orderData?.order) saveOrderToHistory(orderData.order);
        if (settingsData?.cafe_name) setCafeName(settingsData.cafe_name);
      })
      .catch(() => setError('Order not found.'))
      .finally(() => setLoading(false));
  }, [orderId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-[#F9E8D6] to-[#FAF7F2] flex items-center justify-center">
        <div className="w-10 h-10 border-[3px] border-[#17171A] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] flex items-center justify-center p-6">
        <div className="bg-white rounded-[28px] p-8 text-center max-w-sm shadow-crevio border border-[#EAE5DC]">
          <p className="text-[#17171A] font-semibold mb-4">{error || 'Order not found'}</p>
          <button
            onClick={() => navigate('/menu')}
            className="px-6 py-3 rounded-full bg-[#17171A] hover:bg-[#2A2A30] text-white font-semibold text-sm transition"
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
