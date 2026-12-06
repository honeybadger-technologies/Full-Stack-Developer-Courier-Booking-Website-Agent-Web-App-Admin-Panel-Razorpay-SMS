'use client';

import { useState, useEffect, useRef } from 'react';

interface ParcelInfo {
  orderId: string;
  customerName: string;
  qrCode: string;
  address: string;
  quotedWeightKg: number;
}

export default function QrScannerPage() {
  const [scanning, setScanning] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [result, setResult] = useState<ParcelInfo | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<ParcelInfo[]>([]);
  const videoRef = useRef<HTMLVideoElement>(null);

  // Sandbox demo parcels searchable by name or phone
  const DEMO_PARCELS: ParcelInfo[] = [
    {
      orderId: 'ORD-PICKUP-001',
      customerName: 'Priya Sharma',
      qrCode: 'QR-PICKUP-001',
      address: '12 MG Road, Connaught Place, New Delhi 110001',
      quotedWeightKg: 1.5,
    },
    {
      orderId: 'ORD-PICKUP-002',
      customerName: 'Amit Patel',
      qrCode: 'QR-PICKUP-002',
      address: '45 Nehru Place, New Delhi 110019',
      quotedWeightKg: 0.8,
    },
    {
      orderId: 'ORD-PICKUP-003',
      customerName: 'Sneha Reddy',
      qrCode: 'QR-PICKUP-003',
      address: '88 Rajouri Garden, New Delhi 110027',
      quotedWeightKg: 2.3,
    },
  ];

  useEffect(() => {
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      setSearchResults(
        DEMO_PARCELS.filter(
          (p) =>
            p.customerName.toLowerCase().includes(q) ||
            p.orderId.toLowerCase().includes(q) ||
            p.qrCode.toLowerCase().includes(q),
        ),
      );
    } else {
      setSearchResults([]);
    }
  }, [searchQuery]);

  const startScan = async () => {
    setCameraError(null);
    setResult(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setScanning(true);
    } catch {
      setCameraError(
        'Camera access unavailable. Use search by name or phone instead.',
      );
    }
  };

  const stopScan = () => {
    const stream = videoRef.current?.srcObject as MediaStream | null;
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
    }
    setScanning(false);
  };

  const handleScanResult = (qrCode: string) => {
    const parcel = DEMO_PARCELS.find((p) => p.qrCode === qrCode);
    if (parcel) {
      stopScan();
      setResult(parcel);
    } else {
      setCameraError(`QR code "${qrCode}" not found. Try searching by name or phone.`);
    }
  };

  // Simulated QR detection — in production this would use a QR scanning library
  const simulateScan = (code: string) => {
    handleScanResult(code);
  };

  return (
    <div className="max-w-md mx-auto p-4 space-y-4">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Scan Sticker QR</h1>
        <p className="text-sm text-gray-600">
          Scan the pre-printed sticker QR code with your phone camera
        </p>
      </div>

      {cameraError && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-md text-sm text-red-700">
          {cameraError}
        </div>
      )}

      <div className="bg-gray-200 rounded-md aspect-square relative overflow-hidden mb-3">
        {scanning && videoRef.current ? (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="flex flex-col items-center justify-center h-full">
            <svg
              className="w-12 h-12 text-gray-400 mb-2"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            <p className="text-sm text-gray-500">Camera not active</p>
          </div>
        )}
        {!scanning && (
          <button
            onClick={startScan}
            className="absolute bottom-4 right-4 bg-blue-600 text-white px-4 py-2 rounded-lg shadow-lg hover:bg-blue-700 transition-colors"
          >
            Start camera
          </button>
        )}
      </div>

      <div className="flex gap-2">
        <button
          onClick={() => simulateScan('QR-PICKUP-001')}
          disabled={scanning}
          className="flex-1 px-3 py-2 border border-gray-300 rounded-md text-sm disabled:opacity-50 hover:bg-gray-50"
        >
          Demo: QR-PICKUP-001
        </button>
        <button
          onClick={() => simulateScan('QR-PICKUP-002')}
          disabled={scanning}
          className="flex-1 px-3 py-2 border border-gray-300 rounded-md text-sm disabled:opacity-50 hover:bg-gray-50"
        >
          Demo: QR-PICKUP-002
        </button>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          Or search by name or phone
        </label>
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Priya Sharma or ORD-PICKUP-001"
          className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
        />
      </div>

      {searchResults.length > 0 && (
        <div className="space-y-2">
          {searchResults.map((p) => (
            <button
              key={p.orderId}
              onClick={() => setResult(p)}
              className="w-full text-left px-3 py-2 border border-gray-200 rounded-md text-sm hover:bg-gray-50"
            >
              <div className="font-medium">{p.customerName}</div>
              <div className="text-xs text-gray-500">{p.orderId} — {p.qrCode}</div>
            </button>
          ))}
        </div>
      )}

      {result && (
        <div className="p-4 bg-green-50 border border-green-200 rounded-md">
          <h3 className="text-sm font-bold text-green-800 mb-1">
            Parcel found: {result.orderId}
          </h3>
          <p className="text-sm text-gray-700 mb-1">{result.customerName}</p>
          <p className="text-sm text-gray-700 mb-1">{result.qrCode}</p>
          <p className="text-sm text-gray-700 mb-1">{result.address}</p>
          <p className="text-sm text-gray-700">
            Quoted weight: {result.quotedWeightKg} kg
          </p>
          <button
            onClick={() => {
              // Navigate to weight/photo update — link to next step
              window.location.href = `/agent/pickup/${result.orderId}/update`;
            }}
            className="mt-3 px-4 py-2 bg-green-600 text-white rounded-md font-medium hover:bg-green-700 transition-colors"
          >
            Start pickup
          </button>
        </div>
      )}
    </div>
  );
}
