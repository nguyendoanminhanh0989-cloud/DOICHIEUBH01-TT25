import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Save,
  ShieldCheck,
  RotateCcw,
  Eye,
  EyeOff,
  KeyRound,
  ExternalLink,
  PlugZap,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  HardDrive,
  Trash2,
} from 'lucide-react';
import {
  EmrhubConfig,
  EmrhubDiagnosticReport,
  EMRHUB_DEFAULT_BASE_URL,
  EMRHUB_DEFAULT_LOGIN_URL,
  EMRHUB_DEFAULT_PUSH_URL,
  EMRHUB_DEFAULT_RECEIVER_ID,
  EMRHUB_PROTOCOL_VERSION,
  EMRHUB_SERVICE_TYPE,
  EMRHUB_DEFAULT_TXN_TYPE,
  EMRHUB_DEFAULT_MSG_TYPE,
  EMRHUB_DEFAULT_GUI_CONG_VNEID_MOI,
  testEmrhubConfig,
  loadLocalEmrhubConfigSync,
  loadLocalEmrhubConfig,
  saveLocalEmrhubConfig,
  clearLocalEmrhubConfig,
} from '../lib/emrhubService';

export type KskConfig = EmrhubConfig;

const DEFAULT_SYSTEM_FIELDS = {
  apiUrl: EMRHUB_DEFAULT_BASE_URL,
  loginUrl: EMRHUB_DEFAULT_LOGIN_URL,
  pushUrl: EMRHUB_DEFAULT_PUSH_URL,
  version: EMRHUB_PROTOCOL_VERSION,
  serviceType: EMRHUB_SERVICE_TYPE,
  receiverId: EMRHUB_DEFAULT_RECEIVER_ID,
  txnType: EMRHUB_DEFAULT_TXN_TYPE,
  msgType: EMRHUB_DEFAULT_MSG_TYPE,
  guiCongVneidMoi: EMRHUB_DEFAULT_GUI_CONG_VNEID_MOI,
};

type PemKeyType = 'PUBLIC KEY' | 'PRIVATE KEY';

function wrapPemKey(raw: string, type: PemKeyType, trimBody = false): string {
  const value = String(raw || '');
  if (!value.trim()) return '';
  const hasAnyHeader = /-----BEGIN\s+[^-]+-----/i.test(value);
  const beginRe = new RegExp(`-----BEGIN\\s+${type}-----`, 'gi');
  const endRe = new RegExp(`-----END\\s+${type}-----`, 'gi');
  const hasMatchingHeader =
    new RegExp(`-----BEGIN\\s+${type}-----`, 'i').test(value) ||
    new RegExp(`-----END\\s+${type}-----`, 'i').test(value);
  if (hasAnyHeader && !hasMatchingHeader) {
    return trimBody ? value.trim() : value;
  }
  const cleaned = value.replace(beginRe, '').replace(endRe, '').replace(/^\r?\n+|\r?\n+$/g, '');
  if (!cleaned.trim()) return '';
  const body = trimBody ? cleaned.trim() : cleaned;
  return `-----BEGIN ${type}-----\n${body}\n-----END ${type}-----`;
}

function extractEditablePemBody(raw: string, type: PemKeyType): string {
  const value = String(raw || '');
  const fullRe = new RegExp(
    `^-----BEGIN\\s+${type}-----\\r?\\n?([\\s\\S]*?)\\r?\\n?-----END\\s+${type}-----$`,
    'i'
  );
  const match = value.match(fullRe);
  return match ? match[1] : value;
}

interface KskConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (config: KskConfig) => void;
}

export default function KskConfigModal({ isOpen, onClose, onSave }: KskConfigModalProps) {
  const [config, setConfig] = useState<KskConfig>({
    ...DEFAULT_SYSTEM_FIELDS,
    username: '',
    password: '',
    senderId: '',
    publicKey: '',
    privateKey: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [diagReport, setDiagReport] = useState<EmrhubDiagnosticReport | null>(null);
  const [localSaveNotice, setLocalSaveNotice] = useState('');
  const hydratedRef = useRef(false);
  const hasUserEditedRef = useRef(false);

  const applyLoadedConfig = (parsed: Partial<EmrhubConfig>): KskConfig => {
    const resolvedReceiver =
      !parsed.receiverId || parsed.receiverId === 'emrhub'
        ? EMRHUB_DEFAULT_RECEIVER_ID
        : parsed.receiverId;
    return {
      ...DEFAULT_SYSTEM_FIELDS,
      ...parsed,
      apiUrl: parsed.apiUrl || DEFAULT_SYSTEM_FIELDS.apiUrl,
      loginUrl: parsed.loginUrl || DEFAULT_SYSTEM_FIELDS.loginUrl,
      pushUrl: parsed.pushUrl || DEFAULT_SYSTEM_FIELDS.pushUrl,
      version: parsed.version || DEFAULT_SYSTEM_FIELDS.version,
      serviceType: parsed.serviceType || DEFAULT_SYSTEM_FIELDS.serviceType,
      receiverId: resolvedReceiver,
      txnType: parsed.txnType || DEFAULT_SYSTEM_FIELDS.txnType,
      msgType: parsed.msgType || DEFAULT_SYSTEM_FIELDS.msgType,
      guiCongVneidMoi: parsed.guiCongVneidMoi || DEFAULT_SYSTEM_FIELDS.guiCongVneidMoi,
      username: parsed.username || '',
      password: parsed.password || '',
      senderId: parsed.senderId || '',
      publicKey: wrapPemKey(parsed.publicKey || '', 'PUBLIC KEY', true),
      privateKey: wrapPemKey(parsed.privateKey || '', 'PRIVATE KEY', true),
    };
  };

  const updateConfig = (updater: KskConfig | ((prev: KskConfig) => KskConfig)) => {
    hasUserEditedRef.current = true;
    setConfig(updater);
  };

  useEffect(() => {
    if (!isOpen) {
      hydratedRef.current = false;
      return;
    }
    let active = true;
    hydratedRef.current = false;
    hasUserEditedRef.current = false;
    setShowPassword(false);
    setDiagReport(null);
    setLocalSaveNotice('');

    const syncCfg = loadLocalEmrhubConfigSync();
    if (syncCfg) {
      setConfig(applyLoadedConfig(syncCfg));
    }

    loadLocalEmrhubConfig()
      .then(stored => {
        if (!active) return;
        if (stored && !hasUserEditedRef.current) {
          const normalized = applyLoadedConfig(stored);
          setConfig(normalized);
          onSave(normalized);
        }
      })
      .finally(() => {
        if (active) hydratedRef.current = true;
      });

    return () => {
      active = false;
    };
  }, [isOpen]);

  const handleResetDefaults = () => {
    updateConfig(prev => ({
      ...prev,
      ...DEFAULT_SYSTEM_FIELDS,
    }));
  };

  type FieldWarning = { level: 'error' | 'warn'; text: string } | null;

  const fieldWarnings = useMemo(() => {
    const strip = (s?: string) =>
      String(s || '')
        .replace(/-----BEGIN [^-]+-----/g, '')
        .replace(/-----END [^-]+-----/g, '')
        .replace(/\s+/g, '');

    const u = (config.username || '').trim();
    const p = config.password || '';
    const s = (config.senderId || '').trim();
    const rawPub = config.publicKey || '';
    const rawPriv = config.privateKey || '';
    const pubBody = strip(rawPub);
    const privBody = strip(rawPriv);

    let username: FieldWarning = null;
    if (!u) {
      username = { level: 'error', text: 'Thiếu kskUsername.' };
    } else if (/\s/.test(u)) {
      username = { level: 'error', text: 'kskUsername không được chứa khoảng trắng.' };
    } else if (!u.toLowerCase().endsWith('_api')) {
      username = { level: 'warn', text: 'Thông thường kskUsername có đuôi "_api" (VD: 8934285069839_api).' };
    }

    let password: FieldWarning = null;
    if (!p) {
      password = { level: 'error', text: 'Thiếu kskPassword.' };
    } else if (p.trim() !== p) {
      password = { level: 'warn', text: 'Mật khẩu đang có khoảng trắng thừa ở đầu hoặc cuối.' };
    }

    let senderId: FieldWarning = null;
    if (!s) {
      senderId = { level: 'error', text: 'Thiếu kskSenderId.' };
    } else if (/\s/.test(s)) {
      senderId = { level: 'error', text: 'kskSenderId không được chứa khoảng trắng.' };
    } else if (s.toLowerCase().endsWith('_api')) {
      senderId = { level: 'warn', text: 'kskSenderId là Username chính, thường KHÔNG có đuôi "_api".' };
    }

    let publicKey: FieldWarning = null;
    if (!pubBody) {
      publicKey = { level: 'error', text: 'Thiếu kskPublicKey.' };
    } else if (/BEGIN (RSA )?PRIVATE KEY/i.test(rawPub)) {
      publicKey = { level: 'error', text: 'Đang dán nhầm Private Key vào ô Public Key.' };
    } else if (!/-----BEGIN PUBLIC KEY-----/i.test(rawPub) || !/-----END PUBLIC KEY-----/i.test(rawPub)) {
      publicKey = {
        level: 'warn',
        text: 'Thiếu khung -----BEGIN PUBLIC KEY----- ... -----END PUBLIC KEY-----.'
      };
    }

    let privateKey: FieldWarning = null;
    if (!privBody) {
      privateKey = { level: 'error', text: 'Thiếu kskPrivateKey.' };
    } else if (pubBody && pubBody === privBody) {
      privateKey = {
        level: 'error',
        text: 'Ô kskPrivateKey đang bị dán TRÙNG với kskPublicKey! Cần dán đúng Private Key (chuỗi dài hơn) thì mới ký số đẩy hồ sơ được.'
      };
    } else if (/BEGIN PUBLIC KEY/i.test(rawPriv)) {
      privateKey = {
        level: 'error',
        text: 'Chuỗi có tiêu đề PUBLIC KEY, không phải Private Key PKCS#8.'
      };
    } else if (/IDAQAB$/i.test(privBody)) {
      privateKey = {
        level: 'error',
        text: 'Chuỗi kết thúc bằng IDAQAB là Public Key, không phải Private Key PKCS#8.'
      };
    } else if (/BEGIN RSA PRIVATE KEY/i.test(rawPriv)) {
      privateKey = {
        level: 'error',
        text: 'Định dạng PKCS#1 (BEGIN RSA PRIVATE KEY) chưa hỗ trợ, cần PKCS#8 (BEGIN PRIVATE KEY).'
      };
    } else if (!/-----BEGIN PRIVATE KEY-----/i.test(rawPriv) || !/-----END PRIVATE KEY-----/i.test(rawPriv)) {
      privateKey = {
        level: 'warn',
        text: 'Thiếu khung -----BEGIN PRIVATE KEY----- ... -----END PRIVATE KEY-----.'
      };
    }

    return { username, password, senderId, publicKey, privateKey };
  }, [config.username, config.password, config.senderId, config.publicKey, config.privateKey]);

  const buildTrimmedConfig = (): KskConfig => ({
    ...config,
    apiUrl: (config.apiUrl || DEFAULT_SYSTEM_FIELDS.apiUrl).trim(),
    loginUrl: (config.loginUrl || DEFAULT_SYSTEM_FIELDS.loginUrl).trim(),
    pushUrl: (config.pushUrl || DEFAULT_SYSTEM_FIELDS.pushUrl).trim(),
    version: (config.version || DEFAULT_SYSTEM_FIELDS.version).trim(),
    serviceType: (config.serviceType || DEFAULT_SYSTEM_FIELDS.serviceType).trim(),
    receiverId: (config.receiverId || DEFAULT_SYSTEM_FIELDS.receiverId).trim(),
    txnType: (config.txnType || DEFAULT_SYSTEM_FIELDS.txnType).trim(),
    msgType: (config.msgType || DEFAULT_SYSTEM_FIELDS.msgType).trim(),
    guiCongVneidMoi: (config.guiCongVneidMoi || DEFAULT_SYSTEM_FIELDS.guiCongVneidMoi).trim(),
    username: (config.username || '').trim(),
    password: config.password || '',
    senderId: (config.senderId || '').trim(),
    publicKey: wrapPemKey(config.publicKey || '', 'PUBLIC KEY', true),
    privateKey: wrapPemKey(config.privateKey || '', 'PRIVATE KEY', true),
  });

  useEffect(() => {
    if (!isOpen || !hydratedRef.current || !hasUserEditedRef.current) return;
    const timer = window.setTimeout(() => {
      const trimmed = buildTrimmedConfig();
      saveLocalEmrhubConfig(trimmed).catch(() => {});
      onSave(trimmed);
      setLocalSaveNotice('Đã tự động lưu trên trình duyệt máy này (tắt không mất)');
    }, 300);
    return () => window.clearTimeout(timer);
  }, [isOpen, config]);

  const handleSave = async () => {
    const trimmed = buildTrimmedConfig();
    await saveLocalEmrhubConfig(trimmed);
    onSave(trimmed);
    setLocalSaveNotice('Đã lưu trên trình duyệt máy này (tắt không mất)');
    onClose();
  };

  const handleTestConnection = async () => {
    setIsTesting(true);
    setDiagReport(null);
    try {
      const trimmed = buildTrimmedConfig();
      await saveLocalEmrhubConfig(trimmed);
      onSave(trimmed);
      setLocalSaveNotice('Đã tự động lưu trên trình duyệt máy này (tắt không mất)');
      const report = await testEmrhubConfig(trimmed);
      setDiagReport(report);
    } finally {
      setIsTesting(false);
    }
  };

  const handleClearLocalConfig = async () => {
    if (!window.confirm('Xóa toàn bộ thông tin cấu hình EMRHUB đã lưu trên trình duyệt máy này?')) {
      return;
    }
    await clearLocalEmrhubConfig();
    hasUserEditedRef.current = false;
    const emptyCfg: KskConfig = {
      ...DEFAULT_SYSTEM_FIELDS,
      username: '',
      password: '',
      senderId: '',
      publicKey: '',
      privateKey: '',
    };
    setConfig(emptyCfg);
    setDiagReport(null);
    onSave(emptyCfg);
    setLocalSaveNotice('Đã xóa cấu hình khỏi trình duyệt máy này');
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
        />

        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          className="relative w-full max-w-4xl bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        >
          {/* Header */}
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-800">Cấu hình API Khám sức khỏe (EMRHUB)</h3>
                <p className="text-xs text-slate-500 font-medium">
                  Đã setup sẵn 9 thông số chuẩn kết nối • Chỉ cần nhập 5 thông tin tài khoản &amp; khóa bảo mật bên dưới
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-5 overflow-y-auto space-y-5 flex-1">
            {/* CHỈ LƯU CỤC BỘ TRÊN TRÌNH DUYỆT MÁY NÀY */}
            <div className="rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-blue-900">
              <div className="flex items-center gap-2 font-semibold">
                <HardDrive className="w-4 h-4 text-blue-600 shrink-0" />
                <span>
                  Chỉ lưu cục bộ trên trình duyệt máy này (tắt trình duyệt không mất • không lưu lên máy chủ / cơ sở dữ liệu).
                </span>
              </div>
              {localSaveNotice && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                  <CheckCircle2 className="w-3 h-3 shrink-0" />
                  {localSaveNotice}
                </span>
              )}
            </div>

            {/* PHẦN 1: 5 THÔNG TIN CẦN NHẬP */}
            <div className="rounded-xl border-2 border-emerald-200 bg-emerald-50/30 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200/70 pb-2.5">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-emerald-700" />
                  <h4 className="text-sm font-extrabold text-emerald-900">
                    1. 5 THÔNG TIN CẦN NHẬP (Cổng KSK Toàn Dân)
                  </h4>
                </div>
                <a
                  href="https://admin.emrhub.vn/profile"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:text-blue-700 bg-white px-2.5 py-1 rounded-lg border border-blue-200 shadow-2xs"
                >
                  Lấy Key tại admin.emrhub.vn/profile
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-emerald-600 text-white text-[10px] mr-1">1</span>
                    kskUsername <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    autoComplete="off"
                    value={config.username}
                    onChange={e => updateConfig({ ...config, username: e.target.value })}
                    className={`w-full px-3 py-2 bg-white rounded-lg text-sm font-mono focus:outline-none focus:ring-2 ${
                      fieldWarnings.username?.level === 'error'
                        ? 'border-2 border-rose-400 focus:ring-rose-500'
                        : fieldWarnings.username?.level === 'warn'
                        ? 'border-2 border-amber-400 focus:ring-amber-500'
                        : 'border border-emerald-300 focus:ring-emerald-500'
                    }`}
                    placeholder="Nhập Username API cổng KSK toàn dân"
                  />
                  {fieldWarnings.username ? (
                    <p
                      className={`text-[11px] font-bold mt-1 flex items-start gap-1 ${
                        fieldWarnings.username.level === 'error' ? 'text-rose-700' : 'text-amber-700'
                      }`}
                    >
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{fieldWarnings.username.text}</span>
                    </p>
                  ) : (
                    <p className="text-[11px] text-slate-500 mt-1">Nhập Username API của cổng KSK toàn dân</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-emerald-600 text-white text-[10px] mr-1">2</span>
                    kskPassword <span className="text-rose-600">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={config.password || ''}
                      onChange={e => updateConfig({ ...config, password: e.target.value })}
                      className={`w-full pl-3 pr-16 py-2 bg-white rounded-lg text-sm font-mono focus:outline-none focus:ring-2 ${
                        fieldWarnings.password?.level === 'error'
                          ? 'border-2 border-rose-400 focus:ring-rose-500'
                          : fieldWarnings.password?.level === 'warn'
                          ? 'border-2 border-amber-400 focus:ring-amber-500'
                          : 'border border-emerald-300 focus:ring-emerald-500'
                      }`}
                      placeholder="Nhập Password API cổng KSK"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(v => !v)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-600 text-[11px] font-bold cursor-pointer"
                      title={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    >
                      {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>{showPassword ? 'Ẩn' : 'Hiện'}</span>
                    </button>
                  </div>
                  {fieldWarnings.password ? (
                    <p
                      className={`text-[11px] font-bold mt-1 flex items-start gap-1 ${
                        fieldWarnings.password.level === 'error' ? 'text-rose-700' : 'text-amber-700'
                      }`}
                    >
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{fieldWarnings.password.text}</span>
                    </p>
                  ) : (
                    <p className="text-[11px] text-slate-500 mt-1">Nhập Password API của cổng KSK toàn dân</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-emerald-600 text-white text-[10px] mr-1">3</span>
                    kskSenderId <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    autoComplete="off"
                    value={config.senderId}
                    onChange={e => updateConfig({ ...config, senderId: e.target.value })}
                    className={`w-full px-3 py-2 bg-white rounded-lg text-sm font-mono focus:outline-none focus:ring-2 ${
                      fieldWarnings.senderId?.level === 'error'
                        ? 'border-2 border-rose-400 focus:ring-rose-500'
                        : fieldWarnings.senderId?.level === 'warn'
                        ? 'border-2 border-amber-400 focus:ring-amber-500'
                        : 'border border-emerald-300 focus:ring-emerald-500'
                    }`}
                    placeholder="Nhập Username chính cổng KSK toàn dân"
                  />
                  {fieldWarnings.senderId ? (
                    <p
                      className={`text-[11px] font-bold mt-1 flex items-start gap-1 ${
                        fieldWarnings.senderId.level === 'error' ? 'text-rose-700' : 'text-amber-700'
                      }`}
                    >
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{fieldWarnings.senderId.text}</span>
                    </p>
                  ) : (
                    <p className="text-[11px] text-slate-500 mt-1">Nhập Username chính của cổng KSK toàn dân</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-emerald-600 text-white text-[10px] mr-1">4</span>
                    kskPublicKey <span className="text-rose-600">*</span>
                  </label>
                  <div
                    className={`rounded-lg bg-white overflow-hidden transition-shadow ${
                      fieldWarnings.publicKey?.level === 'error'
                        ? 'border-2 border-rose-400 focus-within:ring-2 focus-within:ring-rose-500'
                        : fieldWarnings.publicKey?.level === 'warn'
                        ? 'border-2 border-amber-400 focus-within:ring-2 focus-within:ring-amber-500'
                        : 'border border-emerald-300 focus-within:ring-2 focus-within:ring-emerald-500'
                    }`}
                  >
                    <div className="px-3 py-1 bg-slate-100 border-b border-slate-200 text-[11px] font-mono font-semibold text-emerald-800 select-none flex items-center justify-between">
                      <span>-----BEGIN PUBLIC KEY-----</span>
                      <span className="text-[10px] font-sans font-bold text-emerald-700 bg-emerald-100/80 px-1.5 py-0.5 rounded">
                        Mặc định sẵn
                      </span>
                    </div>
                    <textarea
                      value={extractEditablePemBody(config.publicKey || '', 'PUBLIC KEY')}
                      onChange={e => updateConfig({ ...config, publicKey: wrapPemKey(e.target.value, 'PUBLIC KEY') })}
                      className="w-full px-3 py-1.5 bg-white text-xs font-mono h-24 focus:outline-none resize-none block"
                      placeholder="Chỉ cần dán chuỗi Public Key vào đây..."
                    />
                    <div className="px-3 py-1 bg-slate-100 border-t border-slate-200 text-[11px] font-mono font-semibold text-emerald-800 select-none">
                      -----END PUBLIC KEY-----
                    </div>
                  </div>
                  {fieldWarnings.publicKey ? (
                    <p
                      className={`text-[11px] font-bold mt-1 flex items-start gap-1 ${
                        fieldWarnings.publicKey.level === 'error' ? 'text-rose-700' : 'text-amber-700'
                      }`}
                    >
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{fieldWarnings.publicKey.text}</span>
                    </p>
                  ) : (
                    <p className="text-[11px] text-amber-800 font-medium mt-1">
                      Đã gắn sẵn 2 dòng <code className="bg-amber-100 px-1 rounded">BEGIN/END PUBLIC KEY</code> — chỉ cần dán phần chuỗi Public Key vào giữa (hoặc dán nguyên khối vẫn tự nhận).
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-emerald-600 text-white text-[10px] mr-1">5</span>
                    kskPrivateKey <span className="text-rose-600">*</span>
                  </label>
                  <div
                    className={`rounded-lg bg-white overflow-hidden transition-shadow ${
                      fieldWarnings.privateKey?.level === 'error'
                        ? 'border-2 border-rose-400 focus-within:ring-2 focus-within:ring-rose-500'
                        : fieldWarnings.privateKey?.level === 'warn'
                        ? 'border-2 border-amber-400 focus-within:ring-2 focus-within:ring-amber-500'
                        : 'border border-emerald-300 focus-within:ring-2 focus-within:ring-emerald-500'
                    }`}
                  >
                    <div className="px-3 py-1 bg-slate-100 border-b border-slate-200 text-[11px] font-mono font-semibold text-emerald-800 select-none flex items-center justify-between">
                      <span>-----BEGIN PRIVATE KEY-----</span>
                      <span className="text-[10px] font-sans font-bold text-emerald-700 bg-emerald-100/80 px-1.5 py-0.5 rounded">
                        Mặc định sẵn
                      </span>
                    </div>
                    <textarea
                      value={extractEditablePemBody(config.privateKey || '', 'PRIVATE KEY')}
                      onChange={e => updateConfig({ ...config, privateKey: wrapPemKey(e.target.value, 'PRIVATE KEY') })}
                      className="w-full px-3 py-1.5 bg-white text-xs font-mono h-24 focus:outline-none resize-none block"
                      placeholder="Chỉ cần dán chuỗi Private Key vào đây..."
                    />
                    <div className="px-3 py-1 bg-slate-100 border-t border-slate-200 text-[11px] font-mono font-semibold text-emerald-800 select-none">
                      -----END PRIVATE KEY-----
                    </div>
                  </div>
                  {fieldWarnings.privateKey ? (
                    <p
                      className={`text-[11px] font-bold mt-1 flex items-start gap-1 ${
                        fieldWarnings.privateKey.level === 'error' ? 'text-rose-700' : 'text-amber-700'
                      }`}
                    >
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{fieldWarnings.privateKey.text}</span>
                    </p>
                  ) : (
                    <p className="text-[11px] text-amber-800 font-medium mt-1">
                      Đã gắn sẵn 2 dòng <code className="bg-amber-100 px-1 rounded">BEGIN/END PRIVATE KEY</code> — chỉ cần dán phần chuỗi Private Key vào giữa (hoặc dán nguyên khối vẫn tự nhận).
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* PHẦN 2: CÁC THÔNG SỐ ĐÃ SETUP SẴN */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                <div>
                  <h4 className="text-xs font-extrabold text-slate-700 uppercase tracking-wide">
                    2. Thông số API hệ thống (Đã cấu hình sẵn theo chuẩn EMRHUB)
                  </h4>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateConfig({ ...config, apiUrl: 'https://api-sandbox.emrhub.vn' })}
                    className={`text-[11px] font-bold px-2 py-0.5 rounded border transition-colors cursor-pointer ${
                      config.apiUrl.includes('sandbox')
                        ? 'text-blue-700 bg-blue-100 border-blue-300'
                        : 'text-blue-600 bg-white hover:bg-blue-50 border-blue-200'
                    }`}
                  >
                    Sandbox
                  </button>
                  <button
                    type="button"
                    onClick={() => updateConfig({ ...config, apiUrl: 'https://api.emrhub.vn' })}
                    className={`text-[11px] font-bold px-2 py-0.5 rounded border transition-colors cursor-pointer ${
                      !config.apiUrl.includes('sandbox')
                        ? 'text-emerald-700 bg-emerald-100 border-emerald-300'
                        : 'text-emerald-700 bg-white hover:bg-emerald-50 border-emerald-200'
                    }`}
                  >
                    Chính thức (Production)
                  </button>
                  <button
                    type="button"
                    onClick={handleResetDefaults}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 bg-white hover:bg-slate-100 px-2 py-0.5 rounded border border-slate-300 cursor-pointer"
                    title="Khôi phục 9 thông số hệ thống về mặc định chuẩn"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Mặc định
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">kskUrlDomain</label>
                  <input
                    type="text"
                    value={config.apiUrl}
                    onChange={e => updateConfig({ ...config, apiUrl: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono text-slate-700 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">kskLoginUrl</label>
                  <input
                    type="text"
                    value={config.loginUrl || ''}
                    onChange={e => updateConfig({ ...config, loginUrl: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono text-slate-700 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">kskPushUrl</label>
                  <input
                    type="text"
                    value={config.pushUrl || ''}
                    onChange={e => updateConfig({ ...config, pushUrl: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono text-slate-700 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">kskVersion</label>
                  <input
                    type="text"
                    value={config.version || ''}
                    onChange={e => updateConfig({ ...config, version: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono text-slate-700 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">kskServiceType</label>
                  <input
                    type="text"
                    value={config.serviceType || ''}
                    onChange={e => updateConfig({ ...config, serviceType: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono text-slate-700 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">kskReceiverId</label>
                  <input
                    type="text"
                    value={config.receiverId || ''}
                    onChange={e => updateConfig({ ...config, receiverId: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono text-slate-700 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">kskTxnType</label>
                  <input
                    type="text"
                    value={config.txnType || ''}
                    onChange={e => updateConfig({ ...config, txnType: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono text-slate-700 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">kskMsgType</label>
                  <input
                    type="text"
                    value={config.msgType || ''}
                    onChange={e => updateConfig({ ...config, msgType: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono text-slate-700 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">kskGuiCongVneidMoi</label>
                  <input
                    type="text"
                    value={config.guiCongVneidMoi || ''}
                    onChange={e => updateConfig({ ...config, guiCongVneidMoi: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono text-slate-700 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
              </div>
            </div>

            {/* PHẦN 3: KẾT QUẢ KIỂM TRA KẾT NỐI & RÀ SOÁT LỖI */}
            {diagReport && (
              <div
                className={`rounded-xl border-2 p-4 space-y-2.5 ${
                  diagReport.hasError
                    ? 'border-rose-300 bg-rose-50/50'
                    : diagReport.hasWarning
                      ? 'border-amber-300 bg-amber-50/50'
                      : 'border-emerald-300 bg-emerald-50/50'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-2">
                  <div className="flex items-center gap-2">
                    {diagReport.hasError ? (
                      <XCircle className="w-4 h-4 text-rose-600" />
                    ) : diagReport.hasWarning ? (
                      <AlertTriangle className="w-4 h-4 text-amber-600" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    )}
                    <span className="text-xs font-extrabold uppercase text-slate-800">
                      {diagReport.hasError
                        ? 'Phát hiện lỗi cấu hình / kết nối'
                        : diagReport.hasWarning
                          ? 'Kết nối được nhưng có cảnh báo cần lưu ý'
                          : 'Tất cả 5 bước kiểm tra đều ĐẠT — Sẵn sàng đẩy hồ sơ'}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono font-bold text-slate-500">
                    {diagReport.durationMs} ms
                  </span>
                </div>
                <div className="space-y-1.5">
                  {diagReport.items.map(item => (
                    <div
                      key={item.id}
                      className="flex items-start gap-2 rounded-lg bg-white/90 border border-slate-200 px-3 py-2 text-xs"
                    >
                      {item.status === 'ok' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      ) : item.status === 'warn' ? (
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-slate-800">{item.label}</div>
                        <div
                          className={`mt-0.5 leading-snug ${
                            item.status === 'error'
                              ? 'text-rose-700 font-semibold'
                              : item.status === 'warn'
                                ? 'text-amber-800 font-medium'
                                : 'text-slate-600'
                          }`}
                        >
                          {item.detail}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex flex-wrap items-center justify-between gap-3 mt-auto">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleTestConnection}
                disabled={isTesting}
                className="px-4 py-2 text-sm font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-300 rounded-xl transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                title="Kiểm tra nhanh 5 bước: tài khoản, Public/Private Key, khớp cặp khóa và đăng nhập thử lên cổng EMRHUB"
              >
                {isTesting ? <Loader2 className="w-4 h-4 animate-spin" /> : <PlugZap className="w-4 h-4" />}
                {isTesting ? 'Đang kiểm tra...' : 'Kiểm tra kết nối & Rà soát lỗi'}
              </button>
              <button
                type="button"
                onClick={handleClearLocalConfig}
                className="px-3 py-2 text-xs font-bold text-rose-700 bg-white hover:bg-rose-50 border border-rose-200 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer"
                title="Xóa thông tin cấu hình EMRHUB đã lưu cục bộ trên trình duyệt máy này"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Xóa trên máy này
              </button>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={onClose}
                className="px-5 py-2 text-sm font-bold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-all cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                onClick={handleSave}
                className="px-5 py-2 text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-all shadow-sm shadow-emerald-200 flex items-center gap-2 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                Lưu cấu hình
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
