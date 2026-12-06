'use client';

import { useState, useCallback } from 'react';

interface PickupOrder {
  orderId: string;
  customerName: string;
  quotedWeightKg: number;
}

export default function WeightPhotoPage() {
  const [order, setOrder] = useState<PickupOrder | null>(null);
  const [actualWeight, setActualWeight] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Sandbox: load order by ID from URL or demo
  const loadOrder = useCallback((orderId: string) => {
    const demoOrders: Record<string, PickupOrder> = {
      'ORD-PICKUP-001': {
        orderId: 'ORD-PICKUP-001',
        customerName: 'Priya Sharma',
        quotedWeightKg: 1.5,
      },
      'ORD-PICKUP-002': {
        orderId: 'ORD-PICKUP-002',
        customerName: 'Amit Patel',
        quotedWeightKg: 0.8,
      },
      'ORD-PICKUP-003': {
        orderId: 'ORD-PICKUP-003',
        customerName: 'Sneha Reddy',
        quotedWeightKg: 2.3,
      },
    };
    setOrder(demoOrders[orderId] || null);
  }, []);

  const handlePhoto = (file: File) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      setPhotoUrl(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const submit = async () => {
    const weight = parseFloat(actualWeight);
    if (!weight || weight <= 0) {
      setError('Please enter a valid weight');
      return;
    }

    if (!order) {
      setError('No order selected');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // Sandbox: simulate server update
      const weightDiff = weight - order.quotedWeightKg;
      const absDiff = Math.abs(weightDiff);

      if (absDiff > 0.1) {
        setSuccess(
          weightDiff > 0
            ? `Weight updated: ${weight} kg (+${weightDiff.toFixed(1)} kg vs quoted). Customer will receive a balance payment link via SMS.`
            : `Weight updated: ${weight} kg (${weightDiff.toFixed(1)} kg vs quoted). Customer will receive a credit/refund via SMS.`,
        );
      } else {
        setSuccess(`Weight confirmed: ${weight} kg. No price change needed.`);
      }

      // In production this would call the order update API and send SMS
    } catch {
      setError('Failed to update weight and photo. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  if (!order) {
    return (
      <div className="max-w-sm mx-auto p-4 space-y-4">
        <h1 className="text-xl font-bold text-gray-900">Weight & Photo</h1>
        <p className="text-gray-500">Loading order...</p>
      </div>
    );
  }

  return (
    <div className="max-w-sm mx-auto p-4 space-y-4">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Update Weight & Photo</h1>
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
          Quoted weight: <span className="font-mono">{order.quotedWeightKg} kg</span>
        </p>
      </div>

      <div className="space-y-3">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Actual weight (kg)
          </label>
          <input
            type="number"
            step="0.1"
            min="0.1"
            value={actualWeight}
            onChange={(e) => setActualWeight(e.target.value)}
            placeholder="1.5"
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Parcel photo
          </label>
          <input
            type="file"
            accept="image/*"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handlePhoto(f);
            }}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
          {photoUrl && (
            <img
              src={photoUrl}
              alt="Parcel photo"
              className="mt-2 h-32 w-full object-cover rounded-md border border-gray-200"
            />
          )}
        </div>

        <button
          onClick={submit}
          disabled={loading || !actualWeight || parseFloat(actualWeight) <= 0}
          className="w-full px-4 py-2 bg-blue-600 text-white rounded-md font-medium disabled:opacity-50 disabled:cursor-not-allowed hover:bg-blue-700 transition-colors"
        >
          {loading ? 'Updating...' : 'Save weight & photo'}
        </button>
      </div>

      <p className="text-xs text-gray-500 text-center">
        If the weight differs from the quoted weight, the customer receives an SMS balance payment link or credit/refund.
      </p>
    </div>
  );
}
