'use client';

import { useState } from 'react';

interface OrderStatusInfo {
  orderId: string;
  currentStatus: string;
  customerName: string;
}

export default function PickupStatusPage() {
  const [order, setOrder] = useState<OrderStatusInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Sandbox: load order by ID
  const loadOrder = (orderId: string) => {
    const demoOrders: Record<string, OrderStatusInfo> = {
      'ORD-PICKUP-001': {
        orderId: 'ORD-PICKUP-001',
        currentStatus: 'booked',
        customerName: 'Priya Sharma',
      },
      'ORD-PICKUP-002': {
        orderId: 'ORD-PICKUP-002',
        currentStatus: 'booked',
        customerName: 'Amit Patel',
      },
      'ORD-PICKUP-003': {
        orderId: 'ORD-PICKUP-003',
        currentStatus: 'booked',
        customerName: 'Sneha Reddy',
      },
    };
    setOrder(demoOrders[orderId] || null);
  };

  const transitionStatus = async (newStatus: string) => {
    if (!order) return;

    setLoading(true);
    setError(null);

    try {
      // Sandbox: simulate status transition
      const transitions: Record<string, string> = {
        booked: 'picked_up',
        picked_up: 'shipped',
      };

      const nextStatus = transitions[order.currentStatus];
      if (!nextStatus) {
        setError(`Cannot transition from ${order.currentStatus}`);
        return;
      }

      if (newStatus !== nextStatus) {
        setError(`Invalid transition: ${order.currentStatus} → ${newStatus}`);
        return;
      }

      setSuccess(
        `Order ${order.orderId} marked as ${nextStatus.replace('_', ' ')}.`,
      );
      setOrder({ ...order, currentStatus: nextStatus });
    } catch {
      setError('Failed to update status. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  if (!order) {
    return (
      <div className="max-w-sm mx-auto p-4 space-y-4">
        <h1 className="text-xl font-bold text-gray-900">Order Status</h1>
        <p className="text-gray-500">Loading order...</p>
      </div>
    );
  }

  const canPickUp = order.currentStatus === 'booked';
  const canHandOver = order.currentStatus === 'picked_up';

  return (
    <div className="max-w-sm mx-auto p-4 space-y-4">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Update Order Status</h1>
        <p className="text-sm text-gray-600">{order.orderId}</p>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-md text-sm text-red-700">
          {error}
        </div>
      )}

      {success && (
        <div className="p-3 bg-green-50 border border-green-200 rounded-md text-sm text-green-700">
          {success}
        </div>
      )}

      <div className="p-4 bg-gray-50 border border-gray-200 rounded-md">
        <p className="text-sm font-medium text-gray-900 mb-1">
          {order.customerName}
        </p>
        <p className="text-sm text-gray-600">{order.orderId}</p>
        <p className="text-sm text-gray-600">
          Current status:{' '}
          <span
            className={`font-mono ${
              order.currentStatus === 'delivered'
                ? 'text-green-600'
                : order.currentStatus === 'shipped'
                  ? 'text-blue-600'
                  : order.currentStatus === 'picked_up'
                    ? 'text-yellow-600'
                    : 'text-gray-600'
            }`}
          >
            {order.currentStatus.replace('_', ' ')}
          </span>
        </p>
      </div>

      <div className="space-y-2">
        {canPickUp && (
          <button
            onClick={() => transitionStatus('picked_up')}
            disabled={loading}
            className="w-full px-4 py-2 bg-blue-600 text-white rounded-md font-medium disabled:opacity-50 disabled:cursor-not-allowed hover:bg-blue-700 transition-colors"
          >
            {loading ? 'Updating...' : 'Mark as Picked Up'}
          </button>
        )}

        {canHandOver && (
          <button
            onClick={() => transitionStatus('shipped')}
            disabled={loading}
            className="w-full px-4 py-2 bg-green-600 text-white rounded-md font-medium disabled:opacity-50 disabled:cursor-not-allowed hover:bg-green-700 transition-colors"
          >
            {loading ? 'Updating...' : 'Mark as Handed to Office'}
          </button>
        )}

        {!canPickUp && !canHandOver && (
          <p className="text-sm text-gray-500">
            No further status transitions available from {order.currentStatus}.
          </p>
        )}
      </div>

      <p className="text-xs text-gray-500 text-center">
        Status changes trigger SMS/email notifications to the customer.
      </p>
    </div>
  );
}
