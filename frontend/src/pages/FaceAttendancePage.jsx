import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Camera, MapPin, ShieldAlert, CheckCircle2, LogIn, LogOut as LogOutIcon } from 'lucide-react';
import { apiRequest } from '../utils/api.js';
import { formatDateTimeIN } from '../utils/format.js';
import { useAuth } from '../context/AuthContext.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';

export default function FaceAttendancePage() {
  const { user } = useAuth();
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);

  const [employees, setEmployees] = useState([]);
  const [selectedEmpId, setSelectedEmpId] = useState('');
  const [consent, setConsent] = useState(false);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [capturedPhoto, setCapturedPhoto] = useState(null);
  const [faceVerified, setFaceVerified] = useState(false);

  const [coords, setCoords] = useState(null);
  const [geoError, setGeoError] = useState('');
  const [todayRecord, setTodayRecord] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    apiRequest('/hrms/employees')
      .then((res) => {
        const list = res.employees || [];
        setEmployees(list);
        const initial = user?.employee_id || list.find((e) => e.category === 'Sales Executive')?.id || list[0]?.id || '';
        setSelectedEmpId(String(initial));
      })
      .catch(() => {});
  }, [user?.employee_id]);

  const loadTodayRecord = (empId) => {
    if (!empId) return;
    const today = new Date().toISOString().slice(0, 10);
    apiRequest(`/hrms/attendance?date=${today}&employeeId=${empId}`)
      .then((res) => setTodayRecord(res.attendance?.[0] || null))
      .catch(() => {});
  };

  useEffect(() => {
    loadTodayRecord(selectedEmpId);
  }, [selectedEmpId]);

  useEffect(() => {
    return () => {
      if (videoRef.current?.srcObject) {
        videoRef.current.srcObject.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // Render Leaflet map whenever coords change
  useEffect(() => {
    if (!coords || !mapContainerRef.current) return;
    if (!mapInstanceRef.current) {
      mapInstanceRef.current = L.map(mapContainerRef.current).setView([coords.lat, coords.lng], 15);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
      }).addTo(mapInstanceRef.current);
    } else {
      mapInstanceRef.current.setView([coords.lat, coords.lng], 15);
    }

    // Clear old markers & add current marker
    mapInstanceRef.current.eachLayer((layer) => {
      if (layer instanceof L.CircleMarker || layer instanceof L.Circle) {
        mapInstanceRef.current.removeLayer(layer);
      }
    });

    L.circle([coords.lat, coords.lng], {
      radius: Math.min(coords.accuracy || 40, 200),
      color: '#0f2942',
      fillColor: '#1e4a73',
      fillOpacity: 0.15,
    }).addTo(mapInstanceRef.current);

    L.circleMarker([coords.lat, coords.lng], {
      radius: 8,
      color: '#ffffff',
      weight: 2,
      fillColor: '#15803d',
      fillOpacity: 1,
    })
      .addTo(mapInstanceRef.current)
      .bindPopup(`Captured GPS Checkpoint<br/>Lat: ${coords.lat.toFixed(5)}, Lng: ${coords.lng.toFixed(5)}`)
      .openPopup();
  }, [coords]);

  const startCamera = async () => {
    if (!consent) {
      alert('Please review and accept the consent notice first.');
      return;
    }
    setCameraError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 480, height: 360 } });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        setCameraActive(true);
      }
    } catch (err) {
      setCameraError(`Camera permission denied or unavailable (${err.message}). You may use the Simulated Demo Frame button below for testing without a webcam.`);
    }
  };

  const captureFace = () => {
    if (videoRef.current && canvasRef.current && cameraActive) {
      const ctx = canvasRef.current.getContext('2d');
      canvasRef.current.width = 360;
      canvasRef.current.height = 270;
      ctx.drawImage(videoRef.current, 0, 0, 360, 270);
      setCapturedPhoto(canvasRef.current.toDataURL('image/jpeg', 0.8));
      setFaceVerified(true);
      if (videoRef.current.srcObject) {
        videoRef.current.srcObject.getTracks().forEach((t) => t.stop());
      }
      setCameraActive(false);
    }
  };

  const simulateCameraFrame = () => {
    if (!consent) {
      alert('Please accept the consent notice first.');
      return;
    }
    const canvas = canvasRef.current;
    if (canvas) {
      canvas.width = 360;
      canvas.height = 270;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#0f2942';
      ctx.fillRect(0, 0, 360, 270);
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.arc(180, 110, 46, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(180, 230, 82, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#fbbf24';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText('DEMO SIMULATED FACE CAPTURE', 74, 252);
      setCapturedPhoto(canvas.toDataURL('image/png'));
      setFaceVerified(true);
    }
  };

  const requestLocation = () => {
    if (!consent) {
      alert('Please accept the consent notice first.');
      return;
    }
    setGeoError('');
    if (!navigator.geolocation) {
      setGeoError('Browser Geolocation API is unavailable. Use Demo GPS Checkpoint below.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          source: 'Browser Geolocation API',
        });
      },
      (err) => {
        setGeoError(`Location permission declined or unavailable (${err.message}). You can select a Demo City Checkpoint below.`);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const useDemoCheckpoint = () => {
    if (!consent) {
      alert('Please accept the consent notice first.');
      return;
    }
    setCoords({
      lat: 28.6315,
      lng: 77.2167,
      accuracy: 16.0,
      source: 'Demo Fallback Checkpoint (New Delhi)',
    });
    setGeoError('');
  };

  const handlePunchIn = async () => {
    if (!consent || !faceVerified || !coords) {
      alert('Complete consent, simulated face capture, and GPS capture before Punch In.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest('/hrms/attendance/punch-in', {
        method: 'POST',
        body: {
          employee_id: Number(selectedEmpId),
          latitude: coords.lat,
          longitude: coords.lng,
          location_accuracy: coords.accuracy,
          face_snapshot_captured: true,
          consent_given: true,
          notes: `Verified via ${coords.source}`,
        },
      });
      setTodayRecord(res.record);
      setFeedback('Punch In recorded with timestamp, simulated face verification & GPS coordinates.');
    } catch (err) {
      alert(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handlePunchOut = async () => {
    setSubmitting(true);
    try {
      const res = await apiRequest('/hrms/attendance/punch-out', {
        method: 'POST',
        body: {
          employee_id: Number(selectedEmpId),
          latitude: coords?.lat,
          longitude: coords?.lng,
          notes: 'Demo Punch Out completed',
        },
      });
      setTodayRecord(res.record);
      setFeedback(`Punch Out recorded! Total working hours: ${res.record.working_hours}h.`);
    } catch (err) {
      alert(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Face Verification & Geo-Tagged Attendance Demo"
        subtitle="Demonstrates employee camera check-in, explicit browser GPS permission & live OpenStreetMap checkpoint confirmation."
      />

      {/* Mandatory MVP Disclaimer & Consent Notice */}
      <div className="rounded-md border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
        <div className="flex items-start gap-2.5">
          <ShieldAlert className="h-5 w-5 shrink-0 text-amber-700 mt-0.5" />
          <div className="space-y-1.5">
            <p className="font-bold uppercase tracking-wide text-amber-900">
              Important MVP Notice — Simulated Face Verification &amp; Explicit Permission
            </p>
            <p>
              This demonstration uses a <strong>clearly labelled simulated face verification flow</strong>. A camera preview or snapshot alone does not provide secure biometric identity verification; a production deployment integrates a certified biometric/liveness provider. GPS coordinates are captured only on explicit browser permission.
            </p>
            <label className="mt-2 inline-flex items-center gap-2 font-semibold text-navy-900 cursor-pointer">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="h-4 w-4 rounded border-slate-400"
              />
              I grant explicit consent to access my camera and GPS location for this attendance demonstration.
            </label>
          </div>
        </div>
      </div>

      {feedback && (
        <div className="rounded border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800">
          {feedback}
        </div>
      )}

      {/* Employee Selector + Current Status */}
      <div className="grid grid-cols-1 gap-4 rounded-md border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-3">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Select Employee (Demo)</label>
          <select
            value={selectedEmpId}
            onChange={(e) => setSelectedEmpId(e.target.value)}
            className="w-full rounded border border-slate-300 px-3 py-2 text-xs"
          >
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.employee_code} — {e.full_name} ({e.category})
              </option>
            ))}
          </select>
        </div>
        <div className="text-xs">
          <p className="font-semibold text-slate-500">Today&apos;s Punch In</p>
          <p className="mt-1 font-bold text-slate-900">
            {todayRecord?.punch_in_at ? formatDateTimeIN(todayRecord.punch_in_at) : 'Not Punched In Yet'}
          </p>
          {todayRecord && <div className="mt-1"><StatusBadge status={todayRecord.attendance_status} /></div>}
        </div>
        <div className="text-xs">
          <p className="font-semibold text-slate-500">Today&apos;s Punch Out</p>
          <p className="mt-1 font-bold text-slate-900">
            {todayRecord?.punch_out_at ? formatDateTimeIN(todayRecord.punch_out_at) : 'Pending'}
          </p>
          {todayRecord?.working_hours > 0 && (
            <p className="mt-0.5 text-emerald-700 font-semibold">Worked: {todayRecord.working_hours} hrs</p>
          )}
        </div>
      </div>

      {/* Step 1: Camera & Simulated Face Verification | Step 2: GPS & Map */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-md border border-slate-200 bg-white p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Camera className="h-4 w-4 text-navy-800" />
              Step 1: Camera Capture (Simulated Face Check)
            </h3>
            {faceVerified && <StatusBadge status="SIMULATED_FACE_VERIFIED" label="Simulated Face Verified" />}
          </div>

          <div className="relative flex h-64 items-center justify-center overflow-hidden rounded border border-slate-200 bg-slate-900">
            <video ref={videoRef} autoPlay playsInline muted className={`h-full w-full object-cover ${cameraActive ? 'block' : 'hidden'}`} />
            {capturedPhoto && !cameraActive && (
              <img src={capturedPhoto} alt="Captured demo frame" className="h-full w-full object-contain" />
            )}
            {!cameraActive && !capturedPhoto && (
              <p className="px-4 text-center text-xs text-slate-300">
                Grant consent above and click &quot;Start Camera Preview&quot; to capture a face frame.
              </p>
            )}
            <canvas ref={canvasRef} className="hidden" />
          </div>

          {cameraError && <p className="text-xs text-amber-700 bg-amber-50 p-2 rounded border border-amber-200">{cameraError}</p>}

          <div className="flex flex-wrap gap-2">
            {!cameraActive ? (
              <button
                type="button"
                onClick={startCamera}
                className="rounded bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-800"
              >
                Start Camera Preview
              </button>
            ) : (
              <button
                type="button"
                onClick={captureFace}
                className="rounded bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                Capture &amp; Verify (Simulated)
              </button>
            )}
            <button
              type="button"
              onClick={simulateCameraFrame}
              className="rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Simulate Frame (No Webcam Fallback)
            </button>
          </div>
        </div>

        <div className="rounded-md border border-slate-200 bg-white p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <MapPin className="h-4 w-4 text-navy-800" />
              Step 2: GPS Location &amp; Map Confirmation
            </h3>
            {coords && (
              <span className="text-[11px] font-mono text-emerald-700 font-semibold">
                {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)} (±{Math.round(coords.accuracy || 0)}m)
              </span>
            )}
          </div>

          <div className="h-64 rounded border border-slate-200 bg-slate-100 overflow-hidden relative">
            <div ref={mapContainerRef} className="h-full w-full" />
            {!coords && (
              <div className="absolute inset-0 flex items-center justify-center bg-slate-100/90 text-xs text-slate-500 p-4 text-center">
                Click &quot;Capture Browser GPS&quot; to request device coordinates and display your checkpoint on OpenStreetMap.
              </div>
            )}
          </div>

          {geoError && <p className="text-xs text-amber-700 bg-amber-50 p-2 rounded border border-amber-200">{geoError}</p>}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={requestLocation}
              className="rounded bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-800"
            >
              Capture Browser GPS
            </button>
            <button
              type="button"
              onClick={useDemoCheckpoint}
              className="rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Use Demo Checkpoint (Delhi)
            </button>
          </div>
        </div>
      </div>

      {/* Step 3: Confirm Punch In / Punch Out */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-2 text-xs text-slate-700">
          <CheckCircle2 className={`h-4 w-4 ${consent && faceVerified && coords ? 'text-emerald-600' : 'text-slate-300'}`} />
          <span>
            Checklist: {consent ? 'Consent ✓' : 'Consent ○'} • {faceVerified ? 'Simulated Face ✓' : 'Face ○'} • {coords ? 'GPS Location ✓' : 'GPS ○'}
          </span>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={submitting || !consent || !faceVerified || !coords}
            onClick={handlePunchIn}
            className="inline-flex items-center gap-1.5 rounded bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            <LogIn className="h-4 w-4" /> Confirm Punch In
          </button>
          <button
            type="button"
            disabled={submitting || !todayRecord?.punch_in_at}
            onClick={handlePunchOut}
            className="inline-flex items-center gap-1.5 rounded bg-navy-900 px-4 py-2 text-xs font-semibold text-white hover:bg-navy-800 disabled:opacity-50"
          >
            <LogOutIcon className="h-4 w-4" /> Confirm Punch Out
          </button>
        </div>
      </div>
    </div>
  );
}
