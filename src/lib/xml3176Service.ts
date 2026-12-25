/**
 * MODULE ĐỌC, KIỂM TRA, CHỈNH SỬA & KÝ SỐ XML THEO QUYẾT ĐỊNH 3176/QĐ-BYT & QUYẾT ĐỊNH 3556/QĐ-BYT (18/11/2026)
 * Hỗ trợ đầy đủ Bảng lỗi và Bảng 1 -> Bảng 15 (XML1 -> XML15), chạy song song 3176 & 3556
 * Giải mã & mã hóa lại Base64 UTF-8, bảo toàn cấu trúc CDATA, thứ tự thẻ và vị trí <CHUKYDONVI />
 * Không lưu trữ dữ liệu XML trên trình duyệt (F5 tự xóa sạch hoàn toàn)
 */

import {
  DEFAULT_XML3176_AUDIT_CONFIG,
  runXml3176AuditRules,
  type Xml3176AuditConfig,
  type Xml3176ErrorCategory,
} from './xml3176AuditRules';

export type XmlStandardVersion = '3176' | '3556';

export type Xml3176TableId =
  | 'XML1' | 'XML2' | 'XML3' | 'XML4' | 'XML5'
  | 'XML6' | 'XML7' | 'XML8' | 'XML9' | 'XML10'
  | 'XML11' | 'XML12' | 'XML13' | 'XML14' | 'XML15';

export interface Xml3176TableMeta {
  id: Xml3176TableId;
  tabLabel: string;
  shortTitle: string;
  fullTitle: string;
  rootTag: string;
  listTag?: string;
  itemTag?: string;
  defaultCdataFields: string[];
  defaultFields: string[];
}

export const XML3176_TABLES: Xml3176TableMeta[] = [
  {
    id: 'XML1',
    tabLabel: 'Bảng 1',
    shortTitle: 'Tổng hợp KCB (XML1)',
    fullTitle: 'Bảng 1 (XML1): Chỉ tiêu tổng hợp khám bệnh, chữa bệnh',
    rootTag: 'TONG_HOP',
    defaultCdataFields: ['HO_TEN', 'DIA_CHI', 'LY_DO_VV', 'CHAN_DOAN_VAO', 'CHAN_DOAN_RV', 'PP_DIEU_TRI', 'GHI_CHU'],
    defaultFields: [
      'MA_LK', 'STT', 'MA_BN', 'HO_TEN', 'SO_CCCD', 'NGAY_SINH', 'GIOI_TINH', 'NHOM_MAU',
      'MA_QUOCTICH', 'MA_DANTOC', 'MA_NGHE_NGHIEP', 'DIA_CHI', 'MATINH_CU_TRU', 'MAHUYEN_CU_TRU',
      'MAXA_CU_TRU', 'DIEN_THOAI', 'MA_THE_BHYT', 'MA_DKBD', 'GT_THE_TU', 'GT_THE_DEN',
      'NGAY_MIEN_CCT', 'LY_DO_VV', 'LY_DO_VNT', 'MA_LY_DO_VNT', 'CHAN_DOAN_VAO', 'CHAN_DOAN_RV',
      'MA_BENH_CHINH', 'MA_BENH_KT', 'MA_BENH_YHCT', 'MA_PTTT_QT', 'MA_DOITUONG_KCB',
      'MA_NOI_DI', 'MA_NOI_DEN', 'MA_TAI_NAN', 'NGAY_VAO', 'NGAY_VAO_NOI_TRU', 'NGAY_RA',
      'GIAY_CHUYEN_TUYEN', 'SO_NGAY_DTRI', 'PP_DIEU_TRI', 'KET_QUA_DTRI', 'MA_LOAI_RV',
      'GHI_CHU', 'NGAY_TTOAN', 'T_THUOC', 'T_VTYT', 'T_TONGCHI_BV', 'T_TONGCHI_BH',
      'T_BNTT', 'T_BNCCT', 'T_BHTT', 'T_NGUONKHAC', 'T_BHTT_GDV', 'NAM_QT', 'THANG_QT',
      'MA_LOAI_KCB', 'MA_KHOA', 'MA_CSKCB', 'MA_KHUVUC', 'CAN_NANG', 'CAN_NANG_CON',
      'NAM_NAM_LIEN_TUC', 'NGAY_TAI_KHAM', 'MA_HSBA', 'MA_TTDV', 'DU_PHONG'
    ]
  },
  {
    id: 'XML2',
    tabLabel: 'Bảng 2',
    shortTitle: 'Chi tiết Thuốc (XML2)',
    fullTitle: 'Bảng 2 (XML2): Chỉ tiêu chi tiết thuốc thanh toán BHYT',
    rootTag: 'CHITIEU_CHITIET_THUOC',
    listTag: 'DSACH_CHI_TIET_THUOC',
    itemTag: 'CHI_TIET_THUOC',
    defaultCdataFields: ['TEN_THUOC', 'HAM_LUONG', 'LIEU_DUNG', 'CACH_DUNG'],
    defaultFields: [
      'MA_LK', 'STT', 'MA_THUOC', 'MA_PP_CHEBIEN', 'MA_CSKCB_THUOC', 'MA_NHOM', 'TEN_THUOC',
      'DON_VI_TINH', 'HAM_LUONG', 'DUONG_DUNG', 'DANG_BAO_CHE', 'LIEU_DUNG', 'CACH_DUNG',
      'SO_DANG_KY', 'TT_THAU', 'PHAM_VI', 'TYLE_TT_BH', 'SO_LUONG', 'DON_GIA',
      'THANH_TIEN_BV', 'THANH_TIEN_BH', 'T_NGUONKHAC_NSNN', 'T_NGUONKHAC_VTNN',
      'T_NGUONKHAC_VTTN', 'T_NGUONKHAC_CL', 'T_NGUONKHAC', 'MUC_HUONG', 'T_BNTT',
      'T_BNCCT', 'T_BHTT', 'MA_KHOA', 'MA_BAC_SI', 'MA_DICH_VU', 'NGAY_YL', 'NGAY_TH_YL',
      'MA_PTTT', 'NGUON_CTRA', 'VET_THUONG_TP', 'DU_PHONG'
    ]
  },
  {
    id: 'XML3',
    tabLabel: 'Bảng 3',
    shortTitle: 'Chi tiết DVKT & VTYT (XML3)',
    fullTitle: 'Bảng 3 (XML3): Chỉ tiêu chi tiết dịch vụ kỹ thuật và vật tư y tế',
    rootTag: 'CHITIEU_CHITIET_DVKT_VTYT',
    listTag: 'DSACH_CHI_TIET_DVKT',
    itemTag: 'CHI_TIET_DVKT',
    defaultCdataFields: ['TEN_VAT_TU', 'TEN_DICH_VU'],
    defaultFields: [
      'MA_LK', 'STT', 'MA_DICH_VU', 'MA_PTTT_QT', 'MA_VAT_TU', 'MA_NHOM', 'GOI_VTYT',
      'TEN_VAT_TU', 'TEN_DICH_VU', 'MA_XANG_DAU', 'DON_VI_TINH', 'PHAM_VI', 'SO_LUONG',
      'DON_GIA_BV', 'DON_GIA_BH', 'TT_THAU', 'TYLE_TT_DV', 'TYLE_TT_BH', 'THANH_TIEN_BV',
      'THANH_TIEN_BH', 'T_TRANTT', 'MUC_HUONG', 'T_NGUONKHAC_NSNN', 'T_NGUONKHAC_VTNN',
      'T_NGUONKHAC_VTTN', 'T_NGUONKHAC_CL', 'T_NGUONKHAC', 'T_BNTT', 'T_BNCCT', 'T_BHTT',
      'MA_KHOA', 'MA_GIUONG', 'MA_BAC_SI', 'NGUOI_THUC_HIEN', 'MA_BENH', 'MA_BENH_YHCT',
      'NGAY_YL', 'NGAY_TH_YL', 'NGAY_KQ', 'MA_PTTT', 'VET_THUONG_TP', 'PP_VO_CAM',
      'VI_TRI_TH_DVKT', 'MA_MAY', 'MA_HIEU_SP', 'TAI_SU_DUNG', 'DU_PHONG'
    ]
  },
  {
    id: 'XML4',
    tabLabel: 'Bảng 4',
    shortTitle: 'Dịch vụ Cận lâm sàng (XML4)',
    fullTitle: 'Bảng 4 (XML4): Chỉ tiêu chi tiết dịch vụ cận lâm sàng',
    rootTag: 'CHITIEU_CHITIET_DICHVUCANLAMSANG',
    listTag: 'DSACH_CHI_TIET_CLS',
    itemTag: 'CHI_TIET_CLS',
    defaultCdataFields: ['TEN_CHI_SO', 'GIA_TRI', 'MO_TA', 'KET_LUAN'],
    defaultFields: [
      'MA_LK', 'STT', 'MA_DICH_VU', 'MA_CHI_SO', 'TEN_CHI_SO', 'GIA_TRI', 'DON_VI_DO',
      'MO_TA', 'KET_LUAN', 'NGAY_KQ', 'MA_BS_DOC_KQ', 'DU_PHONG'
    ]
  },
  {
    id: 'XML5',
    tabLabel: 'Bảng 5',
    shortTitle: 'Diễn biến lâm sàng (XML5)',
    fullTitle: 'Bảng 5 (XML5): Chỉ tiêu chi tiết diễn biến lâm sàng',
    rootTag: 'CHITIEU_CHITIET_DIENBIENLAMSANG',
    listTag: 'DSACH_CHI_TIET_DIEN_BIEN_BENH',
    itemTag: 'CHI_TIET_DIEN_BIEN_BENH',
    defaultCdataFields: ['DIEN_BIEN_LS', 'GIAI_DOAN_BENH', 'HOI_CHAN', 'PHAU_THUAT'],
    defaultFields: [
      'MA_LK', 'STT', 'DIEN_BIEN_LS', 'GIAI_DOAN_BENH', 'HOI_CHAN', 'PHAU_THUAT',
      'THOI_DIEM_DBLS', 'NGUOI_THUC_HIEN', 'DU_PHONG'
    ]
  },
  {
    id: 'XML6',
    tabLabel: 'Bảng 6',
    shortTitle: 'Hồ sơ HIV/AIDS (XML6)',
    fullTitle: 'Bảng 6 (XML6): Chỉ tiêu hồ sơ bệnh án chăm sóc và điều trị HIV/AIDS',
    rootTag: 'CHITIEU_CHITIET_HO_SO_BENH_AN_CHAM_SOC_VA_DIEU_TRI_HIV_AIDS',
    defaultCdataFields: [],
    defaultFields: [
      'MA_LK', 'MA_THE_BHYT', 'SO_CCCD', 'NGAY_SINH', 'GIOI_TINH', 'DIA_CHI',
      'MATINH_CU_TRU', 'MAHUYEN_CU_TRU', 'MAXA_CU_TRU', 'NGAYKD_HIV', 'NOI_LAY_MAU_XN',
      'NOI_XN_KD', 'NOI_BDDT_ARV', 'BDDT_ARV', 'MA_PHAC_DO_DIEU_TRI_BD', 'MA_BAC_PHAC_DO_BD',
      'MA_LYDO_DTRI', 'LOAI_DTRI_LAO', 'SANG_LOC_LAO', 'PHACDO_DTRI_LAO', 'NGAYBD_DTRI_LAO',
      'NGAYKT_DTRI_LAO', 'KQ_DTRI_LAO', 'MA_LYDO_XNTL_VR', 'NGAY_XN_TLVR', 'KQ_XNTL_VR',
      'NGAY_KQ_XN_TLVR', 'MA_LOAI_BN', 'GIAI_DOAN_LAM_SANG', 'NHOM_DOI_TUONG',
      'MA_TINH_TRANG_DK', 'LAN_XN_PCR', 'NGAY_XN_PCR', 'NGAY_KQ_XN_PCR', 'MA_KQ_XN_PCR',
      'NGAY_NHAN_TT_MANG_THAI', 'NGAY_BAT_DAU_DT_CTX', 'MA_XU_TRI', 'NGAY_BAT_DAU_XU_TRI',
      'NGAY_KET_THUC_XU_TRI', 'MA_PHAC_DO_DIEU_TRI', 'MA_BAC_PHAC_DO', 'SO_NGAY_CAP_THUOC_ARV',
      'NGAY_CHUYEN_PHAC_DO', 'LY_DO_CHUYEN_PHAC_DO', 'MA_CSKCB', 'DU_PHONG'
    ]
  },
  {
    id: 'XML7',
    tabLabel: 'Bảng 7',
    shortTitle: 'Giấy ra viện (XML7)',
    fullTitle: 'Bảng 7 (XML7): Chỉ tiêu dữ liệu giấy ra viện',
    rootTag: 'CHI_TIEU_DU_LIEU_GIAY_RA_VIEN',
    defaultCdataFields: ['CHAN_DOAN_RV', 'PP_DIEUTRI', 'GHI_CHU'],
    defaultFields: [
      'MA_LK', 'SO_LUU_TRU', 'MA_YTE', 'MA_KHOA_RV', 'NGAY_VAO', 'NGAY_RA',
      'MA_DINH_CHI_THAI', 'NGUYENNHAN_DINHCHI', 'THOIGIAN_DINHCHI', 'TUOI_THAI',
      'CHAN_DOAN_RV', 'PP_DIEUTRI', 'GHI_CHU', 'MA_TTDV', 'MA_BS', 'TEN_BS', 'NGAY_CT',
      'MA_CHA', 'MA_ME', 'MA_THE_TAM', 'HO_TEN_CHA', 'HO_TEN_ME',
      'SO_NGAY_NGHI', 'NGOAITRU_TUNGAY', 'NGOAITRU_DENNGAY', 'DU_PHONG'
    ]
  },
  {
    id: 'XML8',
    tabLabel: 'Bảng 8',
    shortTitle: 'Tóm tắt HSBA (XML8)',
    fullTitle: 'Bảng 8 (XML8): Chỉ tiêu dữ liệu tóm tắt hồ sơ bệnh án',
    rootTag: 'CHI_TIEU_DU_LIEU_TOM_TAT_HO_SO_BENH_AN',
    defaultCdataFields: ['CHAN_DOAN_VAO', 'CHAN_DOAN_RV', 'QT_BENHLY', 'TOMTAT_KQ', 'PP_DIEUTRI', 'GHI_CHU'],
    defaultFields: [
      'MA_LK', 'MA_LOAI_KCB', 'HO_TEN_CHA', 'HO_TEN_ME', 'NGUOI_GIAM_HO', 'DON_VI',
      'NGAY_VAO', 'NGAY_RA', 'CHAN_DOAN_VAO', 'CHAN_DOAN_RV', 'QT_BENHLY',
      'TOMTAT_KQ', 'PP_DIEUTRI', 'NGAY_SINHCON', 'NGAY_CHETCON', 'SO_CONCHET',
      'TT_RAVIEN', 'GHI_CHU', 'MA_TTDV', 'NGAY_CT', 'MA_THE_TAM', 'DU_PHONG'
    ]
  },
  {
    id: 'XML9',
    tabLabel: 'Bảng 9',
    shortTitle: 'Giấy chứng sinh (XML9)',
    fullTitle: 'Bảng 9 (XML9): Chỉ tiêu dữ liệu giấy chứng sinh',
    rootTag: 'CHI_TIEU_DU_LIEU_GIAY_CHUNG_SINH',
    listTag: 'DSACH_GIAY_CHUNG_SINH',
    itemTag: 'DU_LIEU_GIAY_CHUNG_SINH',
    defaultCdataFields: ['HOTEN_NND', 'NOI_DK_THUONGTRU_NND', 'HO_TEN_CHA', 'TEN_CON', 'TINH_TRANG_CON', 'NGUOI_DO_DE', 'NGUOI_GHI_PHIEU'],
    defaultFields: [
      'MA_LK', 'MA_BHXH_NND', 'MA_THE_NND', 'HOTEN_NND', 'NGAYSINH_NND', 'MA_DANTOC_NND',
      'SO_CCCD_NND', 'NGAYCAP_CCCD_NND', 'NOICAP_CCCD_NND', 'NOI_DK_THUONGTRU_NND',
      'MATINH_CU_TRU', 'MAHUYEN_CU_TRU', 'MAXA_CU_TRU', 'HO_TEN_CHA', 'MA_THE_TAM',
      'TEN_CON', 'GIOI_TINH_CON', 'SO_CON', 'LAN_SINH', 'SO_CON_SONG', 'CAN_NANG_CON',
      'NGAY_SINH_CON', 'NOI_SINH_CON', 'TINH_TRANG_CON', 'SINHCON_PHAUTHUAT',
      'SINHCON_DUOI32TUAN', 'GHI_CHU', 'NGUOI_DO_DE', 'NGUOI_GHI_PHIEU', 'NGAY_CT',
      'SO', 'QUYEN_SO', 'MA_TTDV', 'DU_PHONG'
    ]
  },
  {
    id: 'XML10',
    tabLabel: 'Bảng 10',
    shortTitle: 'Giấy nghỉ dưỡng thai (XML10)',
    fullTitle: 'Bảng 10 (XML10): Chỉ tiêu dữ liệu giấy chứng nhận nghỉ dưỡng thai',
    rootTag: 'CHI_TIEU_DU_LIEU_GIAY_NGHI_DUONG_THAI',
    defaultCdataFields: ['CHAN_DOAN_RV', 'PP_DIEUTRI'],
    defaultFields: [
      'MA_LK', 'SO_SERI', 'SO_CT', 'SO_NGAY', 'DON_VI', 'CHAN_DOAN_RV', 'TU_NGAY',
      'DEN_NGAY', 'MA_TTDV', 'TEN_BS', 'MA_BS', 'NGAY_CT', 'DU_PHONG'
    ]
  },
  {
    id: 'XML11',
    tabLabel: 'Bảng 11',
    shortTitle: 'Nghỉ việc hưởng BHXH (XML11)',
    fullTitle: 'Bảng 11 (XML11): Chỉ tiêu dữ liệu giấy chứng nhận nghỉ việc hưởng BHXH',
    rootTag: 'CHI_TIEU_DU_LIEU_GIAY_CHUNG_NHAN_NGHI_VIEC_HUONG_BAO_HIEM_XA_HOI',
    defaultCdataFields: ['DON_VI', 'CHAN_DOAN_RV', 'PP_DIEUTRI', 'HO_TEN_CHA', 'HO_TEN_ME'],
    defaultFields: [
      'MA_LK', 'SO_CT', 'SO_SERI', 'SO_KCB', 'DON_VI', 'MA_BHXH', 'MA_THE_BHYT',
      'CHAN_DOAN_RV', 'PP_DIEUTRI', 'MA_DINH_CHI_THAI', 'NGUYENNHAN_DINHCHI',
      'TUOI_THAI', 'SO_NGAY_NGHI', 'TU_NGAY', 'DEN_NGAY', 'HO_TEN_CHA', 'HO_TEN_ME',
      'MA_TTDV', 'MA_BS', 'NGAY_CT', 'MA_THE_TAM', 'MAU_SO', 'DU_PHONG'
    ]
  },
  {
    id: 'XML12',
    tabLabel: 'Bảng 12',
    shortTitle: 'Giám định Y khoa (XML12)',
    fullTitle: 'Bảng 12 (XML12): Chỉ tiêu dữ liệu biên bản giám định y khoa',
    rootTag: 'CHI_TIEU_DU_LIEU_GIAM_DINH_Y_KHOA',
    defaultCdataFields: ['NGUOI_CHU_TRI', 'HO_TEN', 'DIA_CHI', 'KET_LUAN'],
    defaultFields: [
      'NGUOI_CHU_TRI', 'CHUC_VU', 'NGAY_HOP', 'HO_TEN', 'NGAY_SINH', 'SO_CCCD',
      'NGAY_CAP_CCCD', 'NOI_CAP_CCCD', 'DIA_CHI', 'MATINH_CU_TRU', 'MAHUYEN_CU_TRU',
      'MAXA_CU_TRU', 'MA_BHXH', 'MA_THE_BHYT', 'NGHE_NGHIEP', 'DIEN_THOAI', 'MA_DOI_TUONG',
      'KHAM_GIAM_DINH', 'SO_BIEN_BAN', 'TYLE_TTCT_CU', 'DANG_HUONG_CHE_DO', 'NGAY_CHUNG_TU',
      'SO_GIAY_GIOI_THIEU', 'NGAY_DE_NGHI', 'MA_DONVI', 'GIOI_THIEU_CUA', 'KET_QUA_KHAM',
      'SO_VAN_BAN_CAN_CU', 'TYLE_TTCT_MOI', 'TONG_TYLE_TTCT', 'DANG_KHUYET_TAT',
      'MUC_DO_KHUYET_TAT', 'DE_NGHI', 'DUOC_XACDINH', 'DU_PHONG'
    ]
  },
  {
    id: 'XML13',
    tabLabel: 'Bảng 13',
    shortTitle: 'Giấy chuyển tuyến (XML13)',
    fullTitle: 'Bảng 13 (XML13): Chỉ tiêu dữ liệu giấy chuyển tuyến KCB BHYT',
    rootTag: 'CHI_TIEU_GIAY_CHUYEN_TUYEN',
    defaultCdataFields: ['HO_TEN', 'DIA_CHI', 'DAU_HIEU_LS', 'KQ_XN_CLS', 'CHAN_DOAN_RV', 'PP_DIEUTRI', 'TINH_TRANG_CT', 'HUONG_DIEU_TRI'],
    defaultFields: [
      'MA_LK', 'SO_HOSO', 'SO_CHUYENTUYEN', 'GIAY_CHUYEN_TUYEN', 'MA_CSKCB', 'MA_NOI_DI',
      'MA_NOI_DEN', 'HO_TEN', 'NGAY_SINH', 'GIOI_TINH', 'MA_QUOCTICH', 'MA_DANTOC',
      'MA_NGHE_NGHIEP', 'DIA_CHI', 'MATINH_CU_TRU', 'MAHUYEN_CU_TRU', 'MAXA_CU_TRU',
      'MA_THE_BHYT', 'GT_THE_TU', 'GT_THE_DEN', 'NGAY_VAO', 'NGAY_VAO_NOI_TRU', 'NGAY_RA',
      'DAU_HIEU_LS', 'KQ_XN_CLS', 'CHAN_DOAN_RV', 'PP_DIEUTRI', 'MA_BENH_CHINH',
      'MA_BENH_KT', 'MA_BENH_YHCT', 'TEN_DICH_VU', 'TEN_THUOC', 'PP_DIEU_TRI',
      'MA_LOAI_RV', 'MA_LYDO_CT', 'HUONG_DIEU_TRI', 'PHUONG_TIEN_VC', 'HOTEN_NGUOI_HT',
      'CHUCDANH_NGUOI_HT', 'MA_BAC_SI', 'MA_TTDV', 'DU_PHONG'
    ]
  },
  {
    id: 'XML14',
    tabLabel: 'Bảng 14',
    shortTitle: 'Phiếu hẹn khám lại (XML14)',
    fullTitle: 'Bảng 14 (XML14): Chỉ tiêu dữ liệu phiếu hẹn khám lại',
    rootTag: 'CHI_TIEU_PHIEU_HEN_KHAM_LAI',
    defaultCdataFields: ['HO_TEN', 'DIA_CHI', 'CHAN_DOAN_RV'],
    defaultFields: [
      'MA_LK', 'SO_GIAYHEN_KL', 'MA_CSKCB', 'HO_TEN', 'NGAY_SINH', 'GIOI_TINH',
      'DIA_CHI', 'MA_THE_BHYT', 'GT_THE_TU', 'GT_THE_DEN', 'NGAY_VAO', 'NGAY_VAO_NOI_TRU',
      'NGAY_RA', 'NGAY_HEN_KL', 'CHAN_DOAN_RV', 'MA_BENH_CHINH', 'MA_BENH_KT',
      'MA_BENH_YHCT', 'MA_DOITUONG_KCB', 'MA_BAC_SI', 'MA_TTDV', 'NGAY_CT', 'DU_PHONG'
    ]
  },
  {
    id: 'XML15',
    tabLabel: 'Bảng 15',
    shortTitle: 'Điều trị bệnh Lao (XML15)',
    fullTitle: 'Bảng 15 (XML15): Chỉ tiêu dữ liệu điều trị bệnh Lao',
    rootTag: 'CHITIEU_DIEU_TRI_BENH_LAO',
    listTag: 'DSACH_CHITIEU_DIEU_TRI_BENH_LAO',
    itemTag: 'CHITIEU_DIEU_TRI_BENH_LAO',
    defaultCdataFields: ['HO_TEN', 'CHAN_DOAN_RV'],
    defaultFields: [
      'MA_LK', 'STT', 'MA_BN', 'HO_TEN', 'SO_CCCD', 'PHANLOAI_LAO_VITRI',
      'PHANLOAI_LAO_TIENSU', 'PHANLOAI_LAO_HIV', 'PHANLOAI_LAO_VK', 'PHANLOAI_LAO_KT',
      'LOAI_DTRI_LAO', 'NGAYBD_DTRI_LAO', 'PHACDO_DTRI_LAO', 'NGAYKT_DTRI_LAO',
      'KQ_DTRI_LAO', 'MA_CSKCB', 'NGAYKD_HIV', 'BDDT_ARV', 'NGAY_BAT_DAU_DT_CTX',
      'DU_PHONG'
    ]
  }
];

export const XML3556_TABLE_FIELDS: Partial<Record<Xml3176TableId, string[]>> = {
  XML1: [
    'MA_LK', 'STT', 'MA_BN', 'HO_TEN', 'SO_CCCD', 'NGAY_SINH', 'GIOI_TINH', 'NHOM_MAU',
    'MA_QUOCTICH', 'MA_DANTOC', 'MA_NGHE_NGHIEP', 'DIA_CHI', 'MATINH_CU_TRU', 'MAHUYEN_CU_TRU',
    'MAXA_CU_TRU', 'DIEN_THOAI', 'MA_THE_BHYT', 'MA_DKBD', 'GT_THE_TU', 'GT_THE_DEN',
    'NGAY_MIEN_CCT', 'LY_DO_VV', 'LY_DO_VNT', 'MA_LY_DO_VNT', 'CHAN_DOAN_VAO', 'CHAN_DOAN_RV',
    'MA_BENH_CHINH', 'MA_BENH_KT', 'MA_BENH_KHAC', 'MA_BENH_YHCT', 'MA_PTTT_QT', 'MA_DOITUONG_KCB',
    'MA_NOI_DI', 'MA_NOI_DEN', 'MA_TAI_NAN', 'NGAY_VAO', 'NGAY_VAO_NOI_TRU', 'NGAY_RA',
    'GIAY_CHUYEN_TUYEN', 'SO_NGAY_DTRI', 'PP_DIEU_TRI', 'KET_QUA_DTRI', 'MA_LOAI_RV',
    'GHI_CHU', 'NGAY_TTOAN', 'T_THUOC', 'T_VTYT', 'T_TONGCHI_BV', 'T_TONGCHI_BH',
    'T_BNTT', 'T_BNCCT_LK', 'T_BNCCT', 'T_BHTT', 'T_NGUONKHAC', 'T_BHTT_GDV', 'NAM_QT', 'THANG_QT',
    'MA_LOAI_KCB', 'MA_KHOA', 'MA_CSKCB', 'MA_KHUVUC', 'CAN_NANG', 'CAN_NANG_CON',
    'NAM_NAM_LIEN_TUC', 'NGAY_TAI_KHAM', 'MA_HSBA', 'MA_TTDV', 'DU_PHONG'
  ],
  XML7: [
    'MA_LK', 'SO_LUU_TRU', 'MA_YTE', 'MA_KHOA_RV', 'NGAY_VAO', 'NGAY_VAO_NOI_TRU', 'NGAY_RA',
    'MA_DINH_CHI_THAI', 'NGUYENNHAN_DINHCHI', 'THOIGIAN_DINHCHI', 'TUOI_THAI',
    'CHAN_DOAN_RV', 'PP_DIEUTRI', 'GHI_CHU', 'MA_TTDV', 'MA_BS', 'TEN_BS', 'NGAY_CT',
    'MA_CHA', 'MA_ME', 'MA_THE_TAM', 'HO_TEN_CHA', 'HO_TEN_ME',
    'SO_NGAY_NGHI', 'NGOAITRU_TUNGAY', 'NGOAITRU_DENNGAY', 'DU_PHONG'
  ],
  XML13: [
    'MA_LK', 'SO_HOSO', 'SO_CHUYENTUYEN', 'GIAY_CHUYEN_TUYEN', 'MA_CSKCB', 'MA_NOI_DI',
    'MA_NOI_DEN', 'HO_TEN', 'NGAY_SINH', 'GIOI_TINH', 'MA_QUOCTICH', 'MA_DANTOC',
    'MA_NGHE_NGHIEP', 'DIA_CHI', 'MA_THE_BHYT', 'GT_THE_DEN', 'NGAY_VAO', 'NGAY_VAO_NOI_TRU', 'NGAY_RA',
    'DAU_HIEU_LS', 'CHAN_DOAN_RV', 'QT_BENHLY', 'TOMTAT_KQ', 'PP_DIEUTRI', 'MA_BENH_CHINH',
    'MA_BENH_KT', 'MA_BENH_YHCT', 'TINH_TRANG_CT', 'MA_LOAI_RV', 'MA_LYDO_CT', 'HUONG_DIEU_TRI',
    'PHUONGTIEN_VC', 'HOTEN_NGUOI_HT', 'CHUCDANH_NGUOI_HT', 'MA_BAC_SI', 'MA_TTDV', 'DU_PHONG'
  ],
  XML14: [
    'MA_LK', 'SO_GIAYHEN_KL', 'MA_CSKCB', 'HO_TEN', 'NGAY_SINH', 'GIOI_TINH',
    'DIA_CHI', 'MA_THE_BHYT', 'GT_THE_DEN', 'NGAY_VAO', 'NGAY_VAO_NOI_TRU',
    'NGAY_RA', 'NGAY_HEN_KL', 'CHAN_DOAN_RV', 'MA_BENH_CHINH', 'MA_BENH_KT',
    'MA_BENH_YHCT', 'MA_DOITUONG_KCB', 'MA_BAC_SI', 'MA_TTDV', 'NGAY_CT', 'DU_PHONG'
  ],
};

export function getDefaultFieldsForStandard(
  tableId: Xml3176TableId,
  standard: XmlStandardVersion = '3176'
): string[] {
  if (standard === '3556' && XML3556_TABLE_FIELDS[tableId]) {
    return [...XML3556_TABLE_FIELDS[tableId]!];
  }
  const meta = XML3176_TABLES.find(t => t.id === tableId);
  return meta ? [...meta.defaultFields] : [];
}

export const FIELD_LABELS_3176: Record<string, string> = {
  MA_LK: 'Mã liên kết',
  STT: 'STT',
  MA_BN: 'Mã bệnh nhân',
  HO_TEN: 'Họ và tên',
  SO_CCCD: 'Số CCCD/ĐDCN',
  NGAY_SINH: 'Ngày sinh',
  GIOI_TINH: 'Giới tính (1:Nam, 2:Nữ)',
  NHOM_MAU: 'Nhóm máu',
  MA_QUOCTICH: 'Mã quốc tịch',
  MA_DANTOC: 'Mã dân tộc',
  MA_NGHE_NGHIEP: 'Mã nghề nghiệp',
  DIA_CHI: 'Địa chỉ',
  MATINH_CU_TRU: 'Mã tỉnh cư trú',
  MAHUYEN_CU_TRU: 'Mã huyện cư trú',
  MAXA_CU_TRU: 'Mã xã cư trú',
  DIEN_THOAI: 'Điện thoại',
  MA_THE_BHYT: 'Mã thẻ BHYT',
  MA_DKBD: 'Mã ĐKBĐ',
  GT_THE_TU: 'Giá trị thẻ từ',
  GT_THE_DEN: 'Giá trị thẻ đến',
  NGAY_MIEN_CCT: 'Ngày miễn cùng chi trả',
  LY_DO_VV: 'Lý do vào viện',
  LY_DO_VNT: 'Lý do vào nội trú',
  MA_LY_DO_VNT: 'Mã lý do VNT',
  CHAN_DOAN_VAO: 'Chẩn đoán vào viện',
  CHAN_DOAN_RV: 'Chẩn đoán ra viện',
  MA_BENH_CHINH: 'Mã bệnh chính (ICD-10)',
  MA_BENH_KT: 'Mã bệnh kèm theo',
  MA_BENH_KHAC: 'Mã bệnh khác / loại trừ (3556)',
  MA_BENH_YHCT: 'Mã bệnh YHCT',
  MA_PTTT_QT: 'Mã PTTT quốc tế',
  MA_DOITUONG_KCB: 'Mã đối tượng KCB',
  MA_NOI_DI: 'Mã nơi chuyển đi',
  MA_NOI_DEN: 'Mã nơi chuyển đến',
  MA_CSKCB_DI: 'Mã CSKCB chuyển đi',
  MA_CSKCB_DEN: 'Mã CSKCB chuyển đến',
  MA_TAI_NAN: 'Mã tai nạn',
  NGAY_VAO: 'Ngày giờ vào viện',
  NGAY_VAO_NOI_TRU: 'Ngày giờ vào nội trú',
  NGAY_RA: 'Ngày giờ ra viện',
  GIAY_CHUYEN_TUYEN: 'Số giấy chuyển tuyến',
  SO_NGAY_DTRI: 'Số ngày điều trị',
  PP_DIEU_TRI: 'Phương pháp điều trị',
  PP_DIEUTRI: 'Phương pháp điều trị',
  KET_QUA_DTRI: 'Kết quả điều trị',
  MA_LOAI_RV: 'Mã loại ra viện',
  GHI_CHU: 'Ghi chú',
  NGAY_TTOAN: 'Ngày giờ thanh toán',
  T_THUOC: 'Tổng tiền thuốc',
  T_VTYT: 'Tổng tiền VTYT',
  T_TONGCHI_BV: 'Tổng chi phí BV',
  T_TONGCHI_BH: 'Tổng chi phí BH',
  T_BNTT: 'Bệnh nhân tự trả',
  T_BNCCT_LK: 'BN cùng CT lũy kế năm (3556)',
  T_BNCCT: 'BN cùng chi trả',
  T_BHTT: 'Quỹ BHYT thanh toán',
  T_NGUONKHAC: 'Nguồn khác',
  T_BHTT_GDV: 'BHTT giám định viên',
  NAM_QT: 'Năm quyết toán',
  THANG_QT: 'Tháng quyết toán',
  MA_LOAI_KCB: 'Mã loại KCB',
  MA_KHOA: 'Mã khoa',
  MA_CSKCB: 'Mã CSKCB',
  MA_KHUVUC: 'Mã khu vực',
  CAN_NANG: 'Cân nặng (kg)',
  CAN_NANG_CON: 'Cân nặng con (g)',
  NAM_NAM_LIEN_TUC: 'Ngày đủ 5 năm liên tục',
  NGAY_TAI_KHAM: 'Ngày tái khám',
  MA_HSBA: 'Mã hồ sơ bệnh án',
  MA_TTDV: 'Mã thủ trưởng đơn vị',
  DU_PHONG: 'Dự phòng',
  MA_THUOC: 'Mã thuốc',
  TEN_THUOC: 'Tên thuốc',
  DON_VI_TINH: 'Đơn vị tính',
  HAM_LUONG: 'Hàm lượng',
  DUONG_DUNG: 'Đường dùng',
  DANG_BAO_CHE: 'Dạng bào chế',
  LIEU_DUNG: 'Liều dùng',
  CACH_DUNG: 'Cách dùng',
  SO_DANG_KY: 'Số đăng ký',
  TT_THAU: 'Thông tin thầu',
  PHAM_VI: 'Phạm vi',
  TYLE_TT_BH: 'Tỷ lệ TT BHYT (%)',
  SO_LUONG: 'Số lượng',
  DON_GIA: 'Đơn giá',
  DON_GIA_BV: 'Đơn giá BV',
  DON_GIA_BH: 'Đơn giá BH',
  THANH_TIEN_BV: 'Thành tiền BV',
  THANH_TIEN_BH: 'Thành tiền BH',
  MUC_HUONG: 'Mức hưởng (%)',
  MA_BAC_SI: 'Mã bác sĩ (CCHN)',
  MA_DICH_VU: 'Mã dịch vụ',
  TEN_DICH_VU: 'Tên dịch vụ kỹ thuật',
  MA_VAT_TU: 'Mã vật tư',
  TEN_VAT_TU: 'Tên vật tư y tế',
  NGAY_YL: 'Ngày giờ y lệnh',
  NGAY_TH_YL: 'Ngày giờ thực hiện YL',
  NGAY_KQ: 'Ngày giờ kết quả',
  MA_CHI_SO: 'Mã chỉ số CLS',
  TEN_CHI_SO: 'Tên chỉ số CLS',
  GIA_TRI: 'Giá trị kết quả',
  DON_VI_DO: 'Đơn vị đo',
  MO_TA: 'Mô tả kết quả',
  KET_LUAN: 'Kết luận',
  MA_BS_DOC_KQ: 'Mã BS đọc kết quả',
  DIEN_BIEN_LS: 'Diễn biến lâm sàng',
  GIAI_DOAN_BENH: 'Giai đoạn bệnh',
  HOI_CHAN: 'Hội chẩn',
  PHAU_THUAT: 'Phẫu thuật',
  THOI_DIEM_DBLS: 'Thời điểm diễn biến',
  NGUOI_THUC_HIEN: 'Người thực hiện',
  SO_LUU_TRU: 'Số lưu trữ',
  MA_YTE: 'Mã y tế',
  MA_KHOA_RV: 'Mã khoa ra viện',
  NGAY_CT: 'Ngày chứng từ',
  HO_TEN_CHA: 'Họ tên cha',
  HO_TEN_ME: 'Họ tên mẹ',
  SO_NGAY_NGHI: 'Số ngày nghỉ',
  SO_CT: 'Số chứng từ',
  SO_SERI: 'Số seri',
  SO_KCB: 'Số KCB',
  DON_VI: 'Đơn vị công tác',
  MA_BHXH: 'Mã số BHXH',
  TU_NGAY: 'Từ ngày',
  DEN_NGAY: 'Đến ngày',
  MA_BS: 'Mã bác sĩ',
  TEN_BS: 'Tên bác sĩ',
  MAU_SO: 'Mẫu số',
  TINH_TRANG_CT: 'Tình trạng người bệnh chuyển (3556)',
  QT_BENHLY: 'Quá trình bệnh lý',
  TOMTAT_KQ: 'Tóm tắt kết quả CLS',
  DAU_HIEU_LS: 'Dấu hiệu lâm sàng',
  HUONG_DIEU_TRI: 'Hướng điều trị',
  PHUONGTIEN_VC: 'Phương tiện vận chuyển',
  PHUONG_TIEN_VC: 'Phương tiện vận chuyển',
  HOTEN_NGUOI_HT: 'Họ tên người hộ tống',
  CHUCDANH_NGUOI_HT: 'Chức danh người hộ tống',
  MA_LYDO_CT: 'Mã lý do chuyển',
  SO_HOSO: 'Số hồ sơ',
  SO_CHUYENTUYEN: 'Số chuyển tuyến',
  MA_CHA: 'Mã định danh cha',
  MA_ME: 'Mã định danh mẹ',
  MA_THE_TAM: 'Mã thẻ tạm',
  NGOAITRU_TUNGAY: 'Điều trị ngoại trú từ ngày',
  NGOAITRU_DENNGAY: 'Điều trị ngoại trú đến ngày',
  MA_DINH_CHI_THAI: 'Đình chỉ thai nghén',
  NGUYENNHAN_DINHCHI: 'Nguyên nhân đình chỉ thai',
  THOIGIAN_DINHCHI: 'Thời gian đình chỉ thai',
  TUOI_THAI: 'Tuổi thai (tuần)',
  NGAY_HEN_KL: 'Ngày hẹn khám lại',
  SO_GIAYHEN_KL: 'Số giấy hẹn khám lại',
};

export interface Xml3176Row {
  rowId: string;
  hosoIndex: number;       // Hồ sơ thứ mấy trong <DANHSACHHOSO> (0-based)
  fileHosoIndex: number;   // FILEHOSO thứ mấy trong <HOSO> (0-based)
  itemIndex: number;       // Dòng thứ mấy trong FILEHOSO (0-based)
  tableId: Xml3176TableId;
  maLk: string;
  hoTen: string;
  fields: Record<string, string>;
  fieldOrder: string[];
  cdataTags: string[];
  editedFields?: string[]; // Các trường người dùng đã chủ động chỉnh sửa (ưu tiên giữ nguyên khi chuyển chuẩn)
  rawStt?: string;         // STT gốc từ thẻ <STT> trong file XML lô HIS (chỉ để tham khảo / đối chiếu)
  originalFields?: Record<string, string>; // Giá trị gốc trước khi sửa trên bảng XML 3176/3556 (để tự đổ sang Mẫu 09/BH)
}

export interface Xml3176FileHosoNode {
  hosoIndex: number;
  fileHosoIndex: number;
  loaiHoso: Xml3176TableId;
  originalBase64: string;
  decodedXml: string;
  xmlDeclaration: string;
  hasXmlDeclaration?: boolean;
  sourceStandard?: XmlStandardVersion;
  originalRowCount?: number;
  rootTag: string;
  listTag?: string;
  itemTag?: string;
  isModified: boolean;
}

export interface Xml3176SignatureInfo {
  isSigned: boolean;
  rawChuKyDonViXml: string;
  signatureValue?: string;
  signingTime?: string;
  subjectName?: string;
  certificateBase64?: string;
  serialNumber?: string;
  signedHosoKey?: string; // Danh sách hosoIndex đã được ký trong gói này (VD: "0,1,2")
  signedStandard?: XmlStandardVersion;
}

export interface Xml3176HosoSignState {
  hosoIndex: number;
  isSigned: boolean;
  isModified: boolean;
  signingTime?: string;
  subjectName?: string;
  rawChuKyDonViXml?: string;
  signedXmlContent?: string; // Lưu XML riêng nếu ký lẻ từng HS
  signedStandard?: XmlStandardVersion;
}

export interface Xml3176ValidationError {
  id: string;
  severity: 'error' | 'warning';
  category?: Xml3176ErrorCategory;
  tableId: Xml3176TableId;
  hosoIndex: number;
  rowId?: string;
  maLk: string;
  hoTen: string;
  maDichVu?: string;
  tenDichVu?: string;
  field: string;
  message: string;
}

export interface Xml3176ParsedDoc {
  fileName: string;
  detectedStandard: XmlStandardVersion;
  detectedStandardReason?: string;
  maCskcb: string;
  ngayLap: string;
  soLuongHoSo: number;
  hasUtf8Bom: boolean;
  signature: Xml3176SignatureInfo;
  hosoSignStates: Record<number, Xml3176HosoSignState>; // Trạng thái ký số & chỉnh sửa của từng HOSO (hiển thị ở Bảng 1)
  hosoFiles: Xml3176FileHosoNode[][]; // Theo từng <HOSO>
  tables: Record<Xml3176TableId, Xml3176Row[]>;
  tableColumns: Record<Xml3176TableId, string[]>;
  errors: Xml3176ValidationError[];
}

/**
 * Giải mã Base64 sang chuỗi UTF-8 an toàn (hỗ trợ cả CDATA, HTML entity & double-base64)
 */
export function decodeBase64Utf8(b64: string): string {
  let raw = (b64 || '').trim();
  if (!raw) return '';
  const cdataMatch = raw.match(/^<!\[CDATA\[([\s\S]*?)\]\]>$/i);
  if (cdataMatch) {
    raw = cdataMatch[1].trim();
  }
  if (!raw) return '';
  if (raw.startsWith('&lt;')) {
    return unescapeXmlText(raw).replace(/^\uFEFF/, '');
  }
  const clean = raw.replace(/\s+/g, '');
  if (clean.startsWith('<')) return raw.replace(/^\uFEFF/, '');
  const tryDecodeOnce = (input: string): string | null => {
    try {
      const binary = atob(input);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      return new TextDecoder('utf-8').decode(bytes).replace(/^\uFEFF/, '');
    } catch {
      return null;
    }
  };
  const decoded = tryDecodeOnce(clean);
  if (decoded === null) {
    console.warn('decodeBase64Utf8 fallback: invalid base64');
    return raw;
  }
  const trimmedDecoded = decoded.trim();
  if (trimmedDecoded && !trimmedDecoded.startsWith('<')) {
    const secondPass = tryDecodeOnce(trimmedDecoded.replace(/\s+/g, ''));
    if (secondPass && secondPass.trim().startsWith('<')) {
      return secondPass;
    }
  }
  return decoded;
}

/**
 * Mã hóa chuỗi UTF-8 sang Base64 (tùy chọn ngắt dòng 76 ký tự chuẩn MIME/BHXH)
 */
export function encodeUtf8Base64(text: string, wrapLines = false): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode.apply(null, Array.from(sub));
  }
  const b64 = btoa(binary);
  if (!wrapLines) return b64;
  return b64.replace(/(.{76})/g, '$1\r\n');
}

function unescapeXmlText(val: string): string {
  return val
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function escapeXmlText(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Tách các thẻ con cấp 1 bên trong 1 khối XML bản ghi (ví dụ bên trong <TONG_HOP> hoặc <CHI_TIET_THUOC>)
 */
function parseRecordBlock(blockXml: string): {
  fields: Record<string, string>;
  fieldOrder: string[];
  cdataTags: string[];
} {
  const fieldOrder: string[] = [];
  const cdataTags: string[] = [];
  const outFields: Record<string, string> = {};

  const tagRegex = /<([A-Za-z0-9_]+)(?:\s+[^>]*)?\/>|<([A-Za-z0-9_]+)(?:\s+[^>]*)?>([\s\S]*?)<\/\2>/g;
  let match: RegExpExecArray | null;
  while ((match = tagRegex.exec(blockXml)) !== null) {
    if (match[1]) {
      const tag = match[1];
      if (!(tag in outFields)) fieldOrder.push(tag);
      outFields[tag] = '';
    } else if (match[2]) {
      const tag = match[2];
      const rawInner = match[3] ?? '';
      if (!(tag in outFields)) fieldOrder.push(tag);
      const cdataMatch = rawInner.match(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/);
      if (cdataMatch) {
        cdataTags.push(tag);
        outFields[tag] = cdataMatch[1];
      } else {
        outFields[tag] = unescapeXmlText(rawInner.trim());
      }
    }
  }

  return { fields: outFields, fieldOrder, cdataTags };
}

/**
 * Phân tích nội dung XML của 1 FILEHOSO (sau khi giải mã Base64)
 */
function parseInnerFileHosoXml(
  decodedXml: string,
  tableId: Xml3176TableId,
  hosoIndex: number,
  fileHosoIndex: number
): {
  xmlDeclaration: string;
  hasXmlDeclaration: boolean;
  rootTag: string;
  listTag?: string;
  itemTag?: string;
  rows: Xml3176Row[];
} {
  const meta = XML3176_TABLES.find(t => t.id === tableId) || XML3176_TABLES[0];
  const cleanDecoded = decodedXml.replace(/^\uFEFF/, '');
  const declMatch = cleanDecoded.match(/^\s*(<\?xml[^>]*\?>)/i);
  const hasXmlDeclaration = Boolean(declMatch);
  const xmlDeclaration = declMatch ? declMatch[1] : '';
  const body = cleanDecoded
    .replace(/^\s*<\?xml[^>]*\?>\s*/i, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .trim();

  const rootMatch = body.match(/^<([A-Za-z0-9_:-]+)(?:\s+[^>]*)?>([\s\S]*?)<\/\1>\s*$/i);
  const rootTag = rootMatch ? rootMatch[1] : meta.rootTag;
  const rootInner = rootMatch ? rootMatch[2] : body;

  const dsachMatch = rootInner.match(/<((?:[A-Za-z0-9_-]+:)?DSACH_[A-Za-z0-9_]+)(?:\s+[^>]*)?>([\s\S]*?)<\/\1>/i);
  let listTag: string | undefined = meta.listTag;
  let itemTag: string | undefined = meta.itemTag;
  const rows: Xml3176Row[] = [];

  if (dsachMatch) {
    listTag = dsachMatch[1];
    const listInner = dsachMatch[2];
    const firstItemMatch = listInner.match(/<([A-Za-z0-9_:-]+)(?:\s+[^>]*)?>/);
    itemTag = firstItemMatch ? firstItemMatch[1] : meta.itemTag;
    if (itemTag) {
      const escapedItemTag = itemTag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const itemRegex = new RegExp(`<${escapedItemTag}(?:\\s+[^>]*)?>([\\s\\S]*?)<\\/${escapedItemTag}>`, 'gi');
      let m: RegExpExecArray | null;
      let itemIdx = 0;
      while ((m = itemRegex.exec(listInner)) !== null) {
        const parsed = parseRecordBlock(m[1]);
        rows.push({
          rowId: `${tableId}-H${hosoIndex}-F${fileHosoIndex}-R${itemIdx}`,
          hosoIndex,
          fileHosoIndex,
          itemIndex: itemIdx,
          tableId,
          maLk: parsed.fields.MA_LK || '',
          hoTen: parsed.fields.HO_TEN || parsed.fields.HOTEN_NND || '',
          fields: parsed.fields,
          fieldOrder: parsed.fieldOrder,
          cdataTags: parsed.cdataTags,
        });
        itemIdx++;
      }
    }
  } else if (meta.itemTag && new RegExp(`<${meta.itemTag}(?:\\s+[^>]*)?>`, 'i').test(rootInner)) {
    const itemRegex = new RegExp(`<${meta.itemTag}(?:\\s+[^>]*)?>([\\s\\S]*?)<\\/${meta.itemTag}>`, 'gi');
    let m: RegExpExecArray | null;
    let itemIdx = 0;
    while ((m = itemRegex.exec(rootInner)) !== null) {
      const parsed = parseRecordBlock(m[1]);
      rows.push({
        rowId: `${tableId}-H${hosoIndex}-F${fileHosoIndex}-R${itemIdx}`,
        hosoIndex,
        fileHosoIndex,
        itemIndex: itemIdx,
        tableId,
        maLk: parsed.fields.MA_LK || '',
        hoTen: parsed.fields.HO_TEN || parsed.fields.HOTEN_NND || '',
        fields: parsed.fields,
        fieldOrder: parsed.fieldOrder,
        cdataTags: parsed.cdataTags,
      });
      itemIdx++;
    }
  } else {
    const parsed = parseRecordBlock(rootInner);
    if (parsed.fieldOrder.length > 0) {
      rows.push({
        rowId: `${tableId}-H${hosoIndex}-F${fileHosoIndex}-R0`,
        hosoIndex,
        fileHosoIndex,
        itemIndex: 0,
        tableId,
        maLk: parsed.fields.MA_LK || '',
        hoTen: parsed.fields.HO_TEN || parsed.fields.HOTEN_NND || '',
        fields: parsed.fields,
        fieldOrder: parsed.fieldOrder,
        cdataTags: parsed.cdataTags,
      });
    }
  }

  return { xmlDeclaration, hasXmlDeclaration, rootTag, listTag, itemTag, rows };
}

/**
 * Tự động nhận diện chuẩn XML đầu vào (QĐ 3176/QĐ-BYT hay QĐ 3556/QĐ-BYT ngày 18/11/2026)
 * kèm lý do chi tiết để người dùng kiểm chứng.
 * - Khi có XML1 (<TONG_HOP>): lấy XML1 làm căn cứ quyết định chính. Chỉ khi XML1 có thẻ
 *   đặc trưng QĐ 3556 (MA_BENH_KHAC hoặc T_BNCCT_LK) mới kết luận QĐ 3556; nếu không có thì
 *   kết luận QĐ 3176 (tránh báo sai do XML7 có NGAY_VAO_NOI_TRU hoặc XML13 có TINH_TRANG_CT
 *   hoặc tên file chứa chuỗi 3556).
 * - Chỉ khi file hoàn toàn không có XML1 mới fallback kiểm tra cấu trúc riêng của XML13 (3556)
 *   và tên file.
 */
export function detectXmlStandardWithReason(
  tables: Partial<Record<Xml3176TableId, Xml3176Row[]>>,
  fileName?: string
): { standard: XmlStandardVersion; reason: string } {
  const xml1Rows = tables.XML1;
  if (xml1Rows && xml1Rows.length > 0) {
    const found3556Tags = new Set<string>();
    for (const r of xml1Rows) {
      if ('MA_BENH_KHAC' in r.fields) found3556Tags.add('MA_BENH_KHAC');
      if ('T_BNCCT_LK' in r.fields) found3556Tags.add('T_BNCCT_LK');
      if (found3556Tags.size === 2) break;
    }
    if (found3556Tags.size > 0) {
      return {
        standard: '3556',
        reason: `XML1 có thẻ đặc trưng QĐ 3556: ${Array.from(found3556Tags).join(', ')}`,
      };
    }
    return {
      standard: '3176',
      reason: 'XML1 chuẩn QĐ 3176 — không có thẻ MA_BENH_KHAC / T_BNCCT_LK',
    };
  }

  // Fallback: chỉ áp dụng khi file hoàn toàn KHÔNG có bảng XML1
  const xml13Rows = tables.XML13;
  if (
    xml13Rows &&
    xml13Rows.some(
      r =>
        ('QT_BENHLY' in r.fields || 'TOMTAT_KQ' in r.fields || 'PHUONGTIEN_VC' in r.fields) &&
        !('TEN_DICH_VU' in r.fields) &&
        !('MATINH_CU_TRU' in r.fields)
    )
  ) {
    return {
      standard: '3556',
      reason: 'Không có XML1; XML13 mang cấu trúc riêng QĐ 3556 (QT_BENHLY / TOMTAT_KQ / PHUONGTIEN_VC)',
    };
  }

  if (/(?:^|[_-])3556(?:[_.-]|$)/i.test(fileName || '')) {
    return {
      standard: '3556',
      reason: 'Không có XML1; nhận diện theo tên file chứa mã 3556',
    };
  }

  return {
    standard: '3176',
    reason: 'Không có XML1 và không có dấu hiệu đặc trưng QĐ 3556 — mặc định QĐ 3176',
  };
}

export function detectXmlStandard(
  tables: Partial<Record<Xml3176TableId, Xml3176Row[]>>,
  fileName?: string
): XmlStandardVersion {
  return detectXmlStandardWithReason(tables, fileName).standard;
}

function ensureColumnAtPosition(
  cols: string[],
  colToPlace: string,
  afterKey?: string,
  beforeKey?: string
): string[] {
  const next = cols.filter(c => c !== colToPlace);
  if (afterKey) {
    const idx = next.indexOf(afterKey);
    if (idx !== -1) {
      next.splice(idx + 1, 0, colToPlace);
      return next;
    }
  }
  if (beforeKey) {
    const idx = next.indexOf(beforeKey);
    if (idx !== -1) {
      next.splice(idx, 0, colToPlace);
      return next;
    }
  }
  const duPhongIdx = next.indexOf('DU_PHONG');
  if (duPhongIdx !== -1) {
    next.splice(duPhongIdx, 0, colToPlace);
    return next;
  }
  next.push(colToPlace);
  return next;
}

/**
 * Lấy danh sách cột hiển thị/xuất Excel phù hợp với chuẩn đang chọn (3176 hoặc 3556)
 */
export function getDisplayColumnsForStandard(
  doc: Xml3176ParsedDoc | null,
  tableId: Xml3176TableId,
  standard: XmlStandardVersion = '3176'
): string[] {
  const baseCols =
    doc && doc.tableColumns[tableId] && doc.tableColumns[tableId].length > 0
      ? [...doc.tableColumns[tableId]]
      : getDefaultFieldsForStandard(tableId, standard);

  if (standard === '3556') {
    if (tableId === 'XML1') {
      let cols = ensureColumnAtPosition(baseCols, 'MA_BENH_KHAC', 'MA_BENH_KT', 'MA_BENH_YHCT');
      cols = ensureColumnAtPosition(cols, 'T_BNCCT_LK', 'T_BNTT', 'T_BNCCT');
      return cols;
    }
    if (tableId === 'XML7') {
      return ensureColumnAtPosition(baseCols, 'NGAY_VAO_NOI_TRU', 'NGAY_VAO', 'NGAY_RA');
    }
    if (tableId === 'XML13') {
      const filtered = baseCols.filter(c => c !== 'TEN_DICH_VU' && c !== 'TEN_THUOC' && c !== 'PP_DIEU_TRI');
      return ensureColumnAtPosition(filtered, 'TINH_TRANG_CT', 'MA_BENH_YHCT', 'MA_LOAI_RV');
    }
    return baseCols;
  }

  // standard === '3176'
  if (tableId === 'XML1') {
    return baseCols.filter(c => c !== 'MA_BENH_KHAC' && c !== 'T_BNCCT_LK');
  }
  if (tableId === 'XML7') {
    return baseCols.filter(c => c !== 'NGAY_VAO_NOI_TRU');
  }
  if (tableId === 'XML13') {
    let cols = baseCols.filter(c => c !== 'TINH_TRANG_CT');
    cols = ensureColumnAtPosition(cols, 'TEN_DICH_VU', 'MA_BENH_YHCT', 'MA_LOAI_RV');
    cols = ensureColumnAtPosition(cols, 'TEN_THUOC', 'TEN_DICH_VU', 'MA_LOAI_RV');
    cols = ensureColumnAtPosition(cols, 'PP_DIEU_TRI', 'TEN_THUOC', 'MA_LOAI_RV');
    return cols;
  }
  return baseCols;
}

function transformRowForStandard(
  tableId: Xml3176TableId,
  row: Xml3176Row,
  targetStandard?: XmlStandardVersion,
  hosoFallback?: { tThuoc?: string; tVtyt?: string }
): { keys: string[]; values: Record<string, string> } {
  const baseKeys = [...row.fieldOrder];
  for (const k of Object.keys(row.fields)) {
    if (!baseKeys.includes(k)) baseKeys.push(k);
  }
  const values: Record<string, string> = { ...row.fields };
  const editedSet = new Set(row.editedFields || []);

  if (!targetStandard) {
    return { keys: baseKeys, values };
  }

  if (targetStandard === '3556') {
    if (tableId === 'XML1') {
      let keys = ensureColumnAtPosition(baseKeys, 'MA_BENH_KHAC', 'MA_BENH_KT', 'MA_BENH_YHCT');
      keys = ensureColumnAtPosition(keys, 'T_BNCCT_LK', 'T_BNTT', 'T_BNCCT');
      values.MA_BENH_KHAC = values.MA_BENH_KHAC ?? '';
      values.T_BNCCT_LK = values.T_BNCCT_LK ?? '';
      // QĐ 3556: bỏ đơn vị hành chính cấp huyện và để trống T_THUOC, T_VTYT ở Bảng 1 (trừ khi người dùng chủ động sửa)
      if (!editedSet.has('MAHUYEN_CU_TRU')) values.MAHUYEN_CU_TRU = '';
      if (!editedSet.has('T_THUOC')) values.T_THUOC = '';
      if (!editedSet.has('T_VTYT')) values.T_VTYT = '';
      return { keys, values };
    }
    if (tableId === 'XML7') {
      const keys = ensureColumnAtPosition(baseKeys, 'NGAY_VAO_NOI_TRU', 'NGAY_VAO', 'NGAY_RA');
      values.NGAY_VAO_NOI_TRU = values.NGAY_VAO_NOI_TRU ?? '';
      return { keys, values };
    }
    if (tableId === 'XML6' || tableId === 'XML9' || tableId === 'XML12') {
      if ('MAHUYEN_CU_TRU' in values && !editedSet.has('MAHUYEN_CU_TRU')) {
        values.MAHUYEN_CU_TRU = '';
      }
      return { keys: baseKeys, values };
    }
    if (tableId === 'XML13') {
      const filtered = baseKeys.filter(c => c !== 'TEN_DICH_VU' && c !== 'TEN_THUOC' && c !== 'PP_DIEU_TRI');
      const keys = ensureColumnAtPosition(filtered, 'TINH_TRANG_CT', 'MA_BENH_YHCT', 'MA_LOAI_RV');
      values.TINH_TRANG_CT = values.TINH_TRANG_CT ?? '';
      return { keys, values };
    }
    return { keys: baseKeys, values };
  }

  // targetStandard === '3176'
  if (tableId === 'XML1') {
    const keys = baseKeys.filter(c => c !== 'MA_BENH_KHAC' && c !== 'T_BNCCT_LK');
    if ((values.T_THUOC ?? '').trim() === '' && !editedSet.has('T_THUOC') && hosoFallback?.tThuoc !== undefined) {
      values.T_THUOC = hosoFallback.tThuoc;
    }
    if ((values.T_VTYT ?? '').trim() === '' && !editedSet.has('T_VTYT') && hosoFallback?.tVtyt !== undefined) {
      values.T_VTYT = hosoFallback.tVtyt;
    }
    return { keys, values };
  }
  if (tableId === 'XML7') {
    return { keys: baseKeys.filter(c => c !== 'NGAY_VAO_NOI_TRU'), values };
  }
  if (tableId === 'XML13') {
    let keys = baseKeys.filter(c => c !== 'TINH_TRANG_CT');
    keys = ensureColumnAtPosition(keys, 'TEN_DICH_VU', 'MA_BENH_YHCT', 'MA_LOAI_RV');
    keys = ensureColumnAtPosition(keys, 'TEN_THUOC', 'TEN_DICH_VU', 'MA_LOAI_RV');
    keys = ensureColumnAtPosition(keys, 'PP_DIEU_TRI', 'TEN_THUOC', 'MA_LOAI_RV');
    values.TEN_DICH_VU = values.TEN_DICH_VU ?? '';
    values.TEN_THUOC = values.TEN_THUOC ?? '';
    values.PP_DIEU_TRI = values.PP_DIEU_TRI ?? '';
    return { keys, values };
  }
  return { keys: baseKeys, values };
}

/**
 * Dựng lại chuỗi XML con của 1 FILEHOSO từ danh sách dòng hiện tại (đã bao gồm mọi chỉnh sửa của người dùng)
 */
export function buildInnerFileHosoXml(
  node: Xml3176FileHosoNode,
  rows: Xml3176Row[],
  targetStandard?: XmlStandardVersion,
  hosoFallback?: { tThuoc?: string; tVtyt?: string }
): string {
  const meta = XML3176_TABLES.find(t => t.id === node.loaiHoso);
  const rootTag = node.rootTag || meta?.rootTag || node.loaiHoso;
  const listTag = node.listTag || meta?.listTag;
  const itemTag = node.itemTag || meta?.itemTag;
  const effectiveStd: XmlStandardVersion = targetStandard ?? node.sourceStandard ?? '3176';
  const decl =
    effectiveStd === '3556'
      ? node.hasXmlDeclaration && node.xmlDeclaration
        ? `${node.xmlDeclaration}\r\n`
        : ''
      : `${node.xmlDeclaration || '<?xml version="1.0" encoding="utf-8"?>'}\r\n`;

  const renderFieldLine = (tag: string, val: string, cdataSet: Set<string>, indent: string): string => {
    const safeVal = val ?? '';
    if (safeVal === '') {
      // Toàn bộ 657 file mẫu 3176 & 3556 của BHXH đều dùng cặp thẻ đóng mở <TAG></TAG> thay cho <TAG />
      return `${indent}<${tag}></${tag}>`;
    }
    if (effectiveStd !== '3556' && cdataSet.has(tag)) {
      const safeCdata = safeVal.replace(/\]\]>/g, ']]]]><![CDATA[>');
      return `${indent}<${tag}><![CDATA[${safeCdata}]]></${tag}>`;
    }
    return `${indent}<${tag}>${escapeXmlText(safeVal)}</${tag}>`;
  };

  if (listTag && itemTag) {
    const itemsXml = rows
      .map(r => {
        const cdataSet = new Set(r.cdataTags);
        const { keys, values } = transformRowForStandard(node.loaiHoso, r, targetStandard, hosoFallback);
        const lines = keys.map(k => renderFieldLine(k, values[k] ?? '', cdataSet, '      '));
        return `    <${itemTag}>\r\n${lines.join('\r\n')}\r\n    </${itemTag}>`;
      })
      .join('\r\n');
    return `${decl}<${rootTag}>\r\n  <${listTag}>\r\n${itemsXml}\r\n  </${listTag}>\r\n</${rootTag}>`;
  } else {
    const r = rows[0];
    if (!r) {
      return `${decl}<${rootTag}></${rootTag}>`;
    }
    const cdataSet = new Set(r.cdataTags);
    const { keys, values } = transformRowForStandard(node.loaiHoso, r, targetStandard, hosoFallback);
    const lines = keys.map(k => renderFieldLine(k, values[k] ?? '', cdataSet, '  '));
    return `${decl}<${rootTag}>\r\n${lines.join('\r\n')}\r\n</${rootTag}>`;
  }
}

/**
 * Kiểm tra logic & quy tắc chuẩn 3176 / 3556 để hiển thị vào tab "Bảng lỗi"
 */
export function validateXml3176Doc(
  doc: Xml3176ParsedDoc,
  standard?: XmlStandardVersion,
  auditConfig?: Xml3176AuditConfig
): Xml3176ValidationError[] {
  const std: XmlStandardVersion = standard ?? doc.detectedStandard ?? '3176';
  const errors: Xml3176ValidationError[] = [];
  let errSeq = 1;

  const addError = (
    severity: 'error' | 'warning',
    tableId: Xml3176TableId,
    hosoIndex: number,
    maLk: string,
    hoTen: string,
    field: string,
    message: string,
    rowId?: string,
    category: Xml3176ErrorCategory = 'CAU_TRUC',
    maDichVu?: string,
    tenDichVu?: string
  ) => {
    errors.push({
      id: `ERR-${errSeq++}`,
      severity,
      category,
      tableId,
      hosoIndex,
      rowId,
      maLk,
      hoTen,
      maDichVu,
      tenDichVu,
      field,
      message,
    });
  };

  if (!doc.maCskcb || doc.maCskcb.trim().length < 5) {
    addError('error', 'XML1', 0, '', '', 'MACSKCB', 'Thiếu hoặc sai định dạng Mã CSKCB trong thẻ <THONGTINDONVI>', undefined, 'CAU_TRUC');
  }

  const xml2ByHoso = new Map<number, Xml3176Row[]>();
  for (const r of doc.tables.XML2) {
    const arr = xml2ByHoso.get(r.hosoIndex) || [];
    arr.push(r);
    xml2ByHoso.set(r.hosoIndex, arr);
  }
  const xml3ByHoso = new Map<number, Xml3176Row[]>();
  for (const r of doc.tables.XML3) {
    const arr = xml3ByHoso.get(r.hosoIndex) || [];
    arr.push(r);
    xml3ByHoso.set(r.hosoIndex, arr);
  }

  for (const row of doc.tables.XML1) {
    const f = row.fields;
    const maLk = f.MA_LK || `(Hồ sơ #${row.hosoIndex + 1})`;
    const hoTen = f.HO_TEN || '';

    const requiredXml1 = ['MA_LK', 'HO_TEN', 'NGAY_SINH', 'GIOI_TINH', 'MA_BENH_CHINH', 'NGAY_VAO', 'NGAY_RA', 'MA_LOAI_KCB', 'MA_CSKCB'];
    for (const reqField of requiredXml1) {
      if (!f[reqField] || f[reqField].trim() === '') {
        addError('error', 'XML1', row.hosoIndex, maLk, hoTen, reqField, `Bảng 1 thiếu trường bắt buộc: ${reqField} (${FIELD_LABELS_3176[reqField] || reqField})`, row.rowId, 'CAU_TRUC');
      }
    }

    if (f.NGAY_VAO && f.NGAY_RA && f.NGAY_RA < f.NGAY_VAO) {
      addError('error', 'XML1', row.hosoIndex, maLk, hoTen, 'NGAY_RA', `Ngày ra viện (${f.NGAY_RA}) nhỏ hơn Ngày vào viện (${f.NGAY_VAO})`, row.rowId, 'LOGIC_TG');
    }

    const tThuocXml1 = Number(f.T_THUOC || 0);
    const rowsXml2 = xml2ByHoso.get(row.hosoIndex) || [];
    const sumThuocXml2 = rowsXml2.reduce((acc, r2) => acc + Number(r2.fields.THANH_TIEN_BV || 0), 0);
    if (std === '3176') {
      const hasExplicitTThuoc = (f.T_THUOC || '').trim() !== '';
      if (hasExplicitTThuoc && Math.abs(tThuocXml1 - sumThuocXml2) > 1) {
        addError(
          'warning',
          'XML1',
          row.hosoIndex,
          maLk,
          hoTen,
          'T_THUOC',
          `Lệch tiền thuốc: T_THUOC ở Bảng 1 (${tThuocXml1.toLocaleString('vi-VN')}) ≠ Tổng THANH_TIEN_BV ở Bảng 2 (${sumThuocXml2.toLocaleString('vi-VN')})`,
          row.rowId,
          'CHI_PHI'
        );
      }
    }

    const tTongChiBv = Number(f.T_TONGCHI_BV || 0);
    const rowsXml3 = xml3ByHoso.get(row.hosoIndex) || [];
    const sumDvktXml3 = rowsXml3.reduce((acc, r3) => acc + Number(r3.fields.THANH_TIEN_BV || 0), 0);
    if (Math.abs(tTongChiBv - (sumThuocXml2 + sumDvktXml3)) > 2) {
      addError(
        'warning',
        'XML1',
        row.hosoIndex,
        maLk,
        hoTen,
        'T_TONGCHI_BV',
        `Lệch tổng chi BV: T_TONGCHI_BV (${tTongChiBv.toLocaleString('vi-VN')}) ≠ Tổng Bảng 2 + Bảng 3 (${(sumThuocXml2 + sumDvktXml3).toLocaleString('vi-VN')})`,
        row.rowId,
        'CHI_PHI'
      );
    }

    const tBhtt = Number(f.T_BHTT || 0);
    const tBntt = Number(f.T_BNTT || 0);
    const tBncct = Number(f.T_BNCCT || 0);
    const tNguonKhac = Number(f.T_NGUONKHAC || 0);
    if (Math.abs(tTongChiBv - (tBhtt + tBntt + tBncct + tNguonKhac)) > 2) {
      addError(
        'warning',
        'XML1',
        row.hosoIndex,
        maLk,
        hoTen,
        'T_BHTT',
        `Tổng T_BHTT + T_BNTT + T_BNCCT + T_NGUONKHAC (${(tBhtt + tBntt + tBncct + tNguonKhac).toLocaleString('vi-VN')}) ≠ T_TONGCHI_BV (${tTongChiBv.toLocaleString('vi-VN')})`,
        row.rowId,
        'CHI_PHI'
      );
    }
  }

  for (const row of doc.tables.XML2) {
    const f = row.fields;
    if (!f.MA_THUOC) {
      addError('error', 'XML2', row.hosoIndex, row.maLk, row.hoTen, 'MA_THUOC', 'Bảng 2 thiếu Mã thuốc (MA_THUOC)', row.rowId, 'CAU_TRUC', f.MA_THUOC, f.TEN_THUOC);
    }
    if (!f.TEN_THUOC) {
      addError('error', 'XML2', row.hosoIndex, row.maLk, row.hoTen, 'TEN_THUOC', 'Bảng 2 thiếu Tên thuốc (TEN_THUOC)', row.rowId, 'CAU_TRUC', f.MA_THUOC, f.TEN_THUOC);
    }
    if (!f.MA_BAC_SI) {
      addError('warning', 'XML2', row.hosoIndex, row.maLk, row.hoTen, 'MA_BAC_SI', 'Bảng 2 thiếu Mã bác sĩ chỉ định (MA_BAC_SI)', row.rowId, 'CAU_TRUC', f.MA_THUOC, f.TEN_THUOC);
    }
  }

  for (const row of doc.tables.XML3) {
    const f = row.fields;
    const dvCode = f.MA_DICH_VU || f.MA_VAT_TU || '';
    const dvName = f.TEN_DICH_VU || f.TEN_VAT_TU || '';
    if (!f.MA_DICH_VU && !f.MA_VAT_TU) {
      addError('error', 'XML3', row.hosoIndex, row.maLk, row.hoTen, 'MA_DICH_VU', 'Bảng 3 thiếu cả MA_DICH_VU và MA_VAT_TU', row.rowId, 'CAU_TRUC', dvCode, dvName);
    }
    if (!f.MA_BAC_SI) {
      addError('warning', 'XML3', row.hosoIndex, row.maLk, row.hoTen, 'MA_BAC_SI', 'Bảng 3 thiếu Mã bác sĩ chỉ định (MA_BAC_SI)', row.rowId, 'CAU_TRUC', dvCode, dvName);
    }
  }

  for (const row of doc.tables.XML7) {
    const f = row.fields;
    if (!f.CHAN_DOAN_RV) {
      addError('error', 'XML7', row.hosoIndex, row.maLk, row.hoTen, 'CHAN_DOAN_RV', 'Bảng 7 (Giấy ra viện) thiếu Chẩn đoán ra viện (CHAN_DOAN_RV)', row.rowId, 'CAU_TRUC');
    }
    if (!f.MA_TTDV) {
      addError('warning', 'XML7', row.hosoIndex, row.maLk, row.hoTen, 'MA_TTDV', 'Bảng 7 (Giấy ra viện) thiếu Mã thủ trưởng đơn vị (MA_TTDV)', row.rowId, 'CAU_TRUC');
    }
  }

  for (const row of doc.tables.XML11) {
    const f = row.fields;
    if (!f.TU_NGAY || !f.DEN_NGAY) {
      addError('error', 'XML11', row.hosoIndex, row.maLk, row.hoTen, 'TU_NGAY', 'Bảng 11 thiếu Từ ngày / Đến ngày nghỉ hưởng BHXH', row.rowId, 'CAU_TRUC');
    }
    if (!f.MA_BS || !f.MA_TTDV) {
      addError('warning', 'XML11', row.hosoIndex, row.maLk, row.hoTen, 'MA_BS', 'Bảng 11 thiếu Mã bác sĩ (MA_BS) hoặc Mã thủ trưởng đơn vị (MA_TTDV)', row.rowId, 'CAU_TRUC');
    }
  }

  // Quét thêm toàn bộ quy tắc đối chiếu thời gian / trùng giờ / chồng chéo nhân viên, máy, BN, thiếu mã máy & danh mục
  const auditErrors = runXml3176AuditRules(doc, auditConfig ?? DEFAULT_XML3176_AUDIT_CONFIG, errSeq);
  if (auditErrors.length > 0) {
    errors.push(...auditErrors);
  }

  return errors;
}

/**
 * Chuẩn hóa cột STT của XML2, XML3, XML4, XML5 về 1..N tính riêng cho từng hồ sơ bệnh nhân (theo MA_LK / hosoIndex).
 * Lưu lại STT gốc từ file XML lô HIS vào `r.rawStt` để vẫn đối chiếu được khi cần.
 * KHÔNG động vào XML1 và KHÔNG đánh dấu `fileNode.isModified` để bảo toàn chữ ký số của file XML gốc.
 */
function normalizePerPatientTableStts(tables: Record<Xml3176TableId, Xml3176Row[]>): void {
  const targetTables: Xml3176TableId[] = ['XML2', 'XML3', 'XML4', 'XML5'];
  for (const tableId of targetTables) {
    const rows = tables[tableId];
    if (!rows || rows.length === 0) continue;
    const perPatientCounter = new Map<string, number>();
    for (const r of rows) {
      const patientKey = (r.fields.MA_LK || r.maLk || `H${r.hosoIndex}`).trim();
      const nextSeq = (perPatientCounter.get(patientKey) || 0) + 1;
      perPatientCounter.set(patientKey, nextSeq);
      if (!r.rawStt) {
        r.rawStt = String(r.fields.STT ?? '').trim() || String(nextSeq);
      }
      r.fields.STT = String(nextSeq);
    }
  }
}

/**
 * Đọc và bóc tách toàn bộ file XML 3176 (<GIAMDINHHS> hoặc file XML1..XML15 đơn lẻ)
 */
export function parseXml3176(
  xmlContent: string,
  fileName = 'HOSO_3176.xml',
  auditConfig?: Xml3176AuditConfig
): Xml3176ParsedDoc {
  const hasUtf8Bom = xmlContent.startsWith('\uFEFF');
  const cleanXml = xmlContent.replace(/^\uFEFF/, '');

  const maCskcbMatch = cleanXml.match(/<MACSKCB>([\s\S]*?)<\/MACSKCB>/i);
  const ngayLapMatch = cleanXml.match(/<NGAYLAP>([\s\S]*?)<\/NGAYLAP>/i);
  const soLuongMatch = cleanXml.match(/<SOLUONGHOSO>([\s\S]*?)<\/SOLUONGHOSO>/i);

  const chuKyMatch = cleanXml.match(/<CHUKYDONVI\s*\/>|<CHUKYDONVI>([\s\S]*?)<\/CHUKYDONVI>/i);
  const rawChuKyInner = chuKyMatch && chuKyMatch[1] ? chuKyMatch[1].trim() : '';
  const isSigned = rawChuKyInner.includes('<Signature') || rawChuKyInner.includes('SignatureValue');
  const sigValMatch = rawChuKyInner.match(/<SignatureValue[^>]*>([\s\S]*?)<\/SignatureValue>/i);
  const sigTimeMatch = rawChuKyInner.match(/<SigningTime[^>]*>([\s\S]*?)<\/SigningTime>/i);
  const subjMatch = rawChuKyInner.match(/<X509SubjectName[^>]*>([\s\S]*?)<\/X509SubjectName>/i);
  const certMatch = rawChuKyInner.match(/<X509Certificate[^>]*>([\s\S]*?)<\/X509Certificate>/i);

  const signature: Xml3176SignatureInfo = {
    isSigned,
    rawChuKyDonViXml: chuKyMatch ? chuKyMatch[0] : '<CHUKYDONVI />',
    signatureValue: sigValMatch ? sigValMatch[1].trim() : undefined,
    signingTime: sigTimeMatch ? sigTimeMatch[1].trim() : undefined,
    subjectName: subjMatch ? unescapeXmlText(subjMatch[1].trim()) : undefined,
    certificateBase64: certMatch ? certMatch[1].trim() : undefined,
  };

  const tables: Record<Xml3176TableId, Xml3176Row[]> = {
    XML1: [], XML2: [], XML3: [], XML4: [], XML5: [],
    XML6: [], XML7: [], XML8: [], XML9: [], XML10: [],
    XML11: [], XML12: [], XML13: [], XML14: [], XML15: [],
  };

  const tableColumns: Record<Xml3176TableId, string[]> = {
    XML1: [], XML2: [], XML3: [], XML4: [], XML5: [],
    XML6: [], XML7: [], XML8: [], XML9: [], XML10: [],
    XML11: [], XML12: [], XML13: [], XML14: [], XML15: [],
  };

  const hosoFiles: Xml3176FileHosoNode[][] = [];
  const hosoSignStates: Record<number, Xml3176HosoSignState> = {};

  const hosoRegex = /<(?:[A-Za-z0-9_-]+:)?HOSO(?:\s+[^>]*)?>([\s\S]*?)<\/(?:[A-Za-z0-9_-]+:)?HOSO>/gi;
  const hosoBlocks: string[] = [];
  let hosoMatch: RegExpExecArray | null;
  while ((hosoMatch = hosoRegex.exec(cleanXml)) !== null) {
    hosoBlocks.push(hosoMatch[1]);
  }
  if (hosoBlocks.length === 0 && /<(?:[A-Za-z0-9_-]+:)?FILEHOSO(?:\s+[^>]*)?>/i.test(cleanXml)) {
    hosoBlocks.push(cleanXml);
  }

  let hosoIdx = 0;

  for (const hosoInner of hosoBlocks) {
    const fileNodesForHoso: Xml3176FileHosoNode[] = [];
    const fileRegex = /<(?:[A-Za-z0-9_-]+:)?FILEHOSO(?:\s+[^>]*)?>([\s\S]*?)<\/(?:[A-Za-z0-9_-]+:)?FILEHOSO>/gi;
    let fileMatch: RegExpExecArray | null;
    let fileIdx = 0;

    let hosoMaLk = '';
    let hosoHoTen = '';

    while ((fileMatch = fileRegex.exec(hosoInner)) !== null) {
      const fileInner = fileMatch[1];
      const loaiMatch = fileInner.match(/<(?:[A-Za-z0-9_-]+:)?LOAIHOSO(?:\s+[^>]*)?>([\s\S]*?)<\/(?:[A-Za-z0-9_-]+:)?LOAIHOSO>/i);
      const noiDungMatch = fileInner.match(/<(?:[A-Za-z0-9_-]+:)?NOIDUNGFILE(?:\s+[^>]*)?>([\s\S]*?)<\/(?:[A-Za-z0-9_-]+:)?NOIDUNGFILE>/i);

      const rawLoaiText = (loaiMatch ? loaiMatch[1] : 'XML1')
        .replace(/^[\s]*<!\[CDATA\[([\s\S]*?)\]\]>[\s]*$/i, '$1')
        .trim()
        .toUpperCase();
      const rawLoai = (rawLoaiText || 'XML1') as Xml3176TableId;
      const validLoai: Xml3176TableId = XML3176_TABLES.some(t => t.id === rawLoai) ? rawLoai : 'XML1';
      const originalBase64 = noiDungMatch ? noiDungMatch[1].trim() : '';
      const decodedXml = decodeBase64Utf8(originalBase64);

      const parsedInner = parseInnerFileHosoXml(decodedXml, validLoai, hosoIdx, fileIdx);

      if (validLoai === 'XML1' && parsedInner.rows[0]) {
        hosoMaLk = parsedInner.rows[0].fields.MA_LK || '';
        hosoHoTen = parsedInner.rows[0].fields.HO_TEN || '';
      }

      for (const r of parsedInner.rows) {
        if (!r.maLk && hosoMaLk) r.maLk = hosoMaLk;
        if (!r.hoTen && hosoHoTen) r.hoTen = hosoHoTen;
        tables[validLoai].push(r);

        const colList = tableColumns[validLoai];
        for (const col of r.fieldOrder) {
          if (!colList.includes(col)) colList.push(col);
        }
      }

      fileNodesForHoso.push({
        hosoIndex: hosoIdx,
        fileHosoIndex: fileIdx,
        loaiHoso: validLoai,
        originalBase64,
        decodedXml,
        xmlDeclaration: parsedInner.xmlDeclaration,
        hasXmlDeclaration: parsedInner.hasXmlDeclaration,
        originalRowCount: parsedInner.rows.length,
        rootTag: parsedInner.rootTag,
        listTag: parsedInner.listTag,
        itemTag: parsedInner.itemTag,
        isModified: false,
      });

      fileIdx++;
    }

    const hosoTablesSlice: Partial<Record<Xml3176TableId, Xml3176Row[]>> = {
      XML1: tables.XML1.filter(r => r.hosoIndex === hosoIdx),
      XML7: tables.XML7.filter(r => r.hosoIndex === hosoIdx),
      XML13: tables.XML13.filter(r => r.hosoIndex === hosoIdx),
    };
    const hosoSourceStandard = detectXmlStandard(hosoTablesSlice, fileName);
    for (const fn of fileNodesForHoso) {
      fn.sourceStandard = hosoSourceStandard;
    }

    if (hosoMaLk || hosoHoTen) {
      for (const tId of Object.keys(tables) as Xml3176TableId[]) {
        for (const r of tables[tId]) {
          if (r.hosoIndex === hosoIdx) {
            if (!r.maLk) r.maLk = hosoMaLk;
            if (!r.hoTen) r.hoTen = hosoHoTen;
          }
        }
      }
    }

    hosoSignStates[hosoIdx] = {
      hosoIndex: hosoIdx,
      isSigned,
      isModified: false,
      signingTime: signature.signingTime,
      subjectName: signature.subjectName,
      rawChuKyDonViXml: isSigned ? signature.rawChuKyDonViXml : undefined,
    };

    hosoFiles.push(fileNodesForHoso);
    hosoIdx++;
  }

  for (const meta of XML3176_TABLES) {
    if (tableColumns[meta.id].length === 0) {
      tableColumns[meta.id] = [...meta.defaultFields];
    }
  }

  const detected = detectXmlStandardWithReason(tables, fileName);
  const detectedStandard = detected.standard;
  const detectedStandardReason = detected.reason;

  const allHosoKey = Array.from({ length: hosoFiles.length }, (_, i) => i).join(',');
  if (isSigned) {
    signature.signedHosoKey = allHosoKey;
    signature.signedStandard = detectedStandard;
    for (const key of Object.keys(hosoSignStates)) {
      const idx = Number(key);
      if (hosoSignStates[idx]?.isSigned) {
        hosoSignStates[idx].signedStandard = detectedStandard;
      }
    }
  }

  normalizePerPatientTableStts(tables);

  const parsedDoc: Xml3176ParsedDoc = {
    fileName,
    detectedStandard,
    detectedStandardReason,
    maCskcb: maCskcbMatch ? maCskcbMatch[1].trim() : (tables.XML1[0]?.fields.MA_CSKCB || '49917'),
    ngayLap: ngayLapMatch ? ngayLapMatch[1].trim() : new Date().toISOString().slice(0, 10).replace(/-/g, ''),
    soLuongHoSo: hosoFiles.length || (soLuongMatch ? Number(soLuongMatch[1].trim()) : 0),
    hasUtf8Bom,
    signature,
    hosoSignStates,
    hosoFiles,
    tables,
    tableColumns,
    errors: [],
  };

  parsedDoc.errors = validateXml3176Doc(parsedDoc, detectedStandard, auditConfig);
  return parsedDoc;
}

/**
 * Xây dựng lại file XML 3176 / 3556 chuẩn <GIAMDINHHS> (Có ký số hoặc Không ký số)
 * - LUÔN LUÔN lấy dữ liệu mới nhất đã được chỉnh sửa trong doc.tables (Bảng 1 -> Bảng 15) để dựng lại XML con & mã hóa Base64 UTF-8
 * - Hỗ trợ chuyển đổi chuẩn đầu ra (targetStandard: '3176' | '3556')
 * - Hỗ trợ lọc theo danh sách hồ sơ được tích chọn ở Bảng 1 (selectedHosoIndices)
 * - Đặt thẻ <CHUKYDONVI /> hoặc <CHUKYDONVI><Signature>...</Signature></CHUKYDONVI> đúng vị trí cuối trước </GIAMDINHHS>
 */
export function buildXml3176(
  doc: Xml3176ParsedDoc,
  options?: {
    includeSignature?: boolean;
    customChuKyDonViXml?: string;
    selectedHosoIndices?: number[];
    encodeBase64?: boolean; // Mặc định true (Base64 chuẩn cổng), nếu false sẽ xuất XML giải mã rõ toàn bộ các thẻ bên trong <NOIDUNGFILE>
    targetStandard?: XmlStandardVersion;
  }
): string {
  const includeSig = options?.includeSignature ?? false;
  const shouldEncodeBase64 = options?.encodeBase64 ?? true;
  const effectiveStandard: XmlStandardVersion = options?.targetStandard ?? doc.detectedStandard ?? '3176';
  const bom = doc.hasUtf8Bom ? '\uFEFF' : '';
  const selectedSet =
    options?.selectedHosoIndices && options.selectedHosoIndices.length > 0
      ? new Set(options.selectedHosoIndices)
      : null;

  const hosoBlocks: string[] = [];

  for (let hIdx = 0; hIdx < doc.hosoFiles.length; hIdx++) {
    if (selectedSet && !selectedSet.has(hIdx)) continue;

    const filesInHoso = doc.hosoFiles[hIdx];
    if (!filesInHoso || filesInHoso.length === 0) continue;

    let hosoFallback: { tThuoc?: string; tVtyt?: string } | undefined;
    if (effectiveStandard === '3176') {
      const rows2 = doc.tables.XML2.filter(x => x.hosoIndex === hIdx);
      const rows3 = doc.tables.XML3.filter(x => x.hosoIndex === hIdx);
      const sumThuoc = rows2.reduce((acc, x) => acc + parseMoney3176(x.fields.THANH_TIEN_BV, 0), 0);
      const sumVtyt = rows3.reduce((acc, x) => {
        const maNhom = (x.fields.MA_NHOM || '').trim();
        const maVt = (x.fields.MA_VAT_TU || '').trim();
        if (maNhom === '10' || maNhom === '11' || maVt !== '') {
          return acc + parseMoney3176(x.fields.THANH_TIEN_BV, 0);
        }
        return acc;
      }, 0);
      hosoFallback = {
        tThuoc: formatMoney3176(sumThuoc),
        tVtyt: formatMoney3176(sumVtyt),
      };
    }

    const fileHosoXmlList: string[] = [];

    for (const fNode of filesInHoso) {
      const rowsForFile = doc.tables[fNode.loaiHoso].filter(
        r => r.hosoIndex === fNode.hosoIndex && r.fileHosoIndex === fNode.fileHosoIndex
      );

      if (rowsForFile.length === 0) {
        continue;
      }

      const nodeSourceStd = fNode.sourceStandard ?? doc.detectedStandard ?? '3176';
      const hasRowEdits = rowsForFile.some(r => (r.editedFields?.length || 0) > 0);
      const rowCountChanged =
        fNode.originalRowCount !== undefined && rowsForFile.length !== fNode.originalRowCount;
      const canPreserveOriginal =
        shouldEncodeBase64 &&
        Boolean(fNode.originalBase64) &&
        !fNode.isModified &&
        !hasRowEdits &&
        !rowCountChanged &&
        nodeSourceStd === effectiveStandard;

      if (shouldEncodeBase64) {
        // Chuẩn file đã lên cổng BHXH: Base64 nằm trên MỘT DÒNG duy nhất; nếu bảng không sửa & cùng chuẩn thì giữ nguyên 100% Base64 gốc
        const b64Content = canPreserveOriginal
          ? fNode.originalBase64.replace(/\s+/g, '')
          : encodeUtf8Base64(
              buildInnerFileHosoXml(fNode, rowsForFile, effectiveStandard, hosoFallback),
              false
            );
        fileHosoXmlList.push(
          `<FILEHOSO>\n` +
          `<LOAIHOSO>${fNode.loaiHoso}</LOAIHOSO>\n` +
          `<NOIDUNGFILE>${b64Content}</NOIDUNGFILE>\n` +
          `</FILEHOSO>`
        );
      } else {
        const rebuiltInnerXml = buildInnerFileHosoXml(fNode, rowsForFile, effectiveStandard, hosoFallback);
        // Xuất XML KHÔNG MÃ HÓA: hiển thị trực tiếp đầy đủ các thẻ XML của Bảng 1..15 bên trong <NOIDUNGFILE>
        const innerWithoutDecl = rebuiltInnerXml
          .replace(/^\s*<\?xml[^>]*\?>\s*/, '')
          .split(/\r?\n/)
          .map(line => `                        ${line}`)
          .join('\n');
        fileHosoXmlList.push(
          `                <FILEHOSO>\n` +
          `                    <LOAIHOSO>${fNode.loaiHoso}</LOAIHOSO>\n` +
          `                    <NOIDUNGFILE>\n${innerWithoutDecl}\n                    </NOIDUNGFILE>\n` +
          `                </FILEHOSO>`
        );
      }
    }

    if (fileHosoXmlList.length > 0) {
      hosoBlocks.push(
        shouldEncodeBase64
          ? `<HOSO>\n${fileHosoXmlList.join('\n')}\n</HOSO>`
          : `            <HOSO>\n` +
            `${fileHosoXmlList.join('\n')}\n` +
            `            </HOSO>`
      );
    }
  }

  let chuKyLine = shouldEncodeBase64 ? '<CHUKYDONVI />' : '    <CHUKYDONVI />';
  const chuKyIndent = shouldEncodeBase64 ? '' : '    ';
  if (includeSig) {
    if (options?.customChuKyDonViXml) {
      chuKyLine = `${chuKyIndent}${options.customChuKyDonViXml.trim()}`;
    } else if (selectedSet && selectedSet.size === 1) {
      const onlyIdx = Array.from(selectedSet)[0];
      const st = doc.hosoSignStates[onlyIdx];
      if (st?.isSigned && st.rawChuKyDonViXml) {
        chuKyLine = `${chuKyIndent}${st.rawChuKyDonViXml.trim()}`;
      } else if (doc.signature.isSigned && doc.signature.rawChuKyDonViXml) {
        chuKyLine = `${chuKyIndent}${doc.signature.rawChuKyDonViXml.trim()}`;
      }
    } else if (doc.signature.isSigned && doc.signature.rawChuKyDonViXml) {
      chuKyLine = `${chuKyIndent}${doc.signature.rawChuKyDonViXml.trim()}`;
    }
  }

  if (shouldEncodeBase64) {
    // Định dạng giống file đã lên cổng BHXH: có xmlns:xsd/xsi, không thụt lề, Base64 một dòng
    return (
      `${bom}<?xml version="1.0" encoding="utf-8"?>\n` +
      `<GIAMDINHHS xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">\n` +
      `<THONGTINDONVI>\n` +
      `<MACSKCB>${escapeXmlText(doc.maCskcb)}</MACSKCB>\n` +
      `</THONGTINDONVI>\n` +
      `<THONGTINHOSO>\n` +
      `<NGAYLAP>${escapeXmlText(doc.ngayLap)}</NGAYLAP>\n` +
      `<SOLUONGHOSO>${hosoBlocks.length}</SOLUONGHOSO>\n` +
      `<DANHSACHHOSO>\n` +
      `${hosoBlocks.join('\n')}\n` +
      `</DANHSACHHOSO>\n` +
      `</THONGTINHOSO>\n` +
      `${chuKyLine}\n` +
      `</GIAMDINHHS>`
    );
  }

  const xmlOut =
    `${bom}<?xml version="1.0" encoding="utf-8"?>\n` +
    `<GIAMDINHHS>\n` +
    `    <THONGTINDONVI>\n` +
    `        <MACSKCB>${escapeXmlText(doc.maCskcb)}</MACSKCB>\n` +
    `    </THONGTINDONVI>\n` +
    `    <THONGTINHOSO>\n` +
    `        <NGAYLAP>${escapeXmlText(doc.ngayLap)}</NGAYLAP>\n` +
    `        <SOLUONGHOSO>${hosoBlocks.length}</SOLUONGHOSO>\n` +
    `        <DANHSACHHOSO>\n` +
    `${hosoBlocks.join('\n')}\n` +
    `        </DANHSACHHOSO>\n` +
    `    </THONGTINHOSO>\n` +
    `${chuKyLine}\n` +
    `</GIAMDINHHS>`;

  return xmlOut;
}

export interface SplitXml3176FileItem {
  hosoIndex: number;
  maLk: string;
  hoTen: string;
  fileName: string;
  xml: string;
  isSigned: boolean;
}

function sanitizeSplitXmlFilePart(raw: string): string {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/[\\/:*?"<>|\s]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
  return cleaned || 'HS';
}

/**
 * Tách lẻ từng hồ sơ KCB thành các file XML <GIAMDINHHS> độc lập (SOLUONGHOSO = 1),
 * tuân thủ chuẩn QĐ 3176 hoặc QĐ 3556. Đánh chỉ mục O(N) một lần nên tách 1.800+ hồ sơ vẫn rất nhanh.
 */
export function buildSplitXml3176Files(
  doc: Xml3176ParsedDoc,
  options?: {
    selectedHosoIndices?: number[];
    targetStandard?: XmlStandardVersion;
    includeSignature?: boolean;
    encodeBase64?: boolean;
    fileSuffix?: string;
  }
): SplitXml3176FileItem[] {
  const includeSig = options?.includeSignature ?? false;
  const shouldEncodeBase64 = options?.encodeBase64 ?? true;
  const effectiveStandard: XmlStandardVersion =
    options?.targetStandard ?? doc.detectedStandard ?? '3176';
  const bom = doc.hasUtf8Bom ? '\uFEFF' : '';
  const suffix = (options?.fileSuffix || '').trim();

  const targetIndices =
    options?.selectedHosoIndices && options.selectedHosoIndices.length > 0
      ? options.selectedHosoIndices
      : Array.from({ length: doc.hosoFiles.length }, (_, i) => i);

  // Tiền chỉ mục O(N) toàn bộ bảng XML1..XML15 một lần duy nhất
  const rowsByTableAndFile = new Map<Xml3176TableId, Map<string, Xml3176Row[]>>();
  const rowsByHosoXml2 = new Map<number, Xml3176Row[]>();
  const rowsByHosoXml3 = new Map<number, Xml3176Row[]>();
  const xml1ByHoso = new Map<number, Xml3176Row>();

  for (const meta of XML3176_TABLES) {
    const tId = meta.id;
    const rows = doc.tables[tId] || [];
    const fileMap = new Map<string, Xml3176Row[]>();
    for (const r of rows) {
      const fKey = `${r.hosoIndex}:${r.fileHosoIndex}`;
      const arr = fileMap.get(fKey);
      if (arr) arr.push(r);
      else fileMap.set(fKey, [r]);

      if (tId === 'XML1' && !xml1ByHoso.has(r.hosoIndex)) {
        xml1ByHoso.set(r.hosoIndex, r);
      } else if (tId === 'XML2') {
        const a2 = rowsByHosoXml2.get(r.hosoIndex);
        if (a2) a2.push(r);
        else rowsByHosoXml2.set(r.hosoIndex, [r]);
      } else if (tId === 'XML3') {
        const a3 = rowsByHosoXml3.get(r.hosoIndex);
        if (a3) a3.push(r);
        else rowsByHosoXml3.set(r.hosoIndex, [r]);
      }
    }
    rowsByTableAndFile.set(tId, fileMap);
  }

  const usedFileNames = new Set<string>();
  const result: SplitXml3176FileItem[] = [];

  for (const hIdx of targetIndices) {
    const filesInHoso = doc.hosoFiles[hIdx];
    if (!filesInHoso || filesInHoso.length === 0) continue;

    const xml1Row = xml1ByHoso.get(hIdx);
    const maLk = (xml1Row?.fields.MA_LK || `HS_${hIdx + 1}`).trim();
    const hoTen = (xml1Row?.fields.HO_TEN || xml1Row?.hoTen || '').trim();
    const st = doc.hosoSignStates[hIdx];
    const sameStdSig = Boolean(
      st?.isSigned &&
        !st.isModified &&
        (st.signedStandard ?? doc.detectedStandard ?? '3176') === effectiveStandard
    );

    const safeMaLk = sanitizeSplitXmlFilePart(maLk);
    const suffixPart = suffix ? `_${suffix}` : '';
    let candidateName = `${safeMaLk}_${effectiveStandard}${suffixPart}.xml`;
    if (usedFileNames.has(candidateName.toLowerCase())) {
      candidateName = `${safeMaLk}_HS${hIdx + 1}_${effectiveStandard}${suffixPart}.xml`;
    }
    usedFileNames.add(candidateName.toLowerCase());

    // Nếu đã có bản ký số riêng khớp chuẩn -> dùng nguyên bản đã ký
    if (includeSig && shouldEncodeBase64 && sameStdSig && st?.signedXmlContent) {
      result.push({
        hosoIndex: hIdx,
        maLk,
        hoTen,
        fileName: candidateName,
        xml: st.signedXmlContent,
        isSigned: true,
      });
      continue;
    }

    let hosoFallback: { tThuoc?: string; tVtyt?: string } | undefined;
    if (effectiveStandard === '3176') {
      const rows2 = rowsByHosoXml2.get(hIdx) || [];
      const rows3 = rowsByHosoXml3.get(hIdx) || [];
      const sumThuoc = rows2.reduce((acc, x) => acc + parseMoney3176(x.fields.THANH_TIEN_BV, 0), 0);
      const sumVtyt = rows3.reduce((acc, x) => {
        const maNhom = (x.fields.MA_NHOM || '').trim();
        const maVt = (x.fields.MA_VAT_TU || '').trim();
        if (maNhom === '10' || maNhom === '11' || maVt !== '') {
          return acc + parseMoney3176(x.fields.THANH_TIEN_BV, 0);
        }
        return acc;
      }, 0);
      hosoFallback = {
        tThuoc: formatMoney3176(sumThuoc),
        tVtyt: formatMoney3176(sumVtyt),
      };
    }

    const fileHosoXmlList: string[] = [];
    for (const fNode of filesInHoso) {
      const rowsForFile =
        rowsByTableAndFile.get(fNode.loaiHoso)?.get(`${fNode.hosoIndex}:${fNode.fileHosoIndex}`) ||
        [];
      if (rowsForFile.length === 0) continue;

      const nodeSourceStd = fNode.sourceStandard ?? doc.detectedStandard ?? '3176';
      const hasRowEdits = rowsForFile.some(r => (r.editedFields?.length || 0) > 0);
      const rowCountChanged =
        fNode.originalRowCount !== undefined && rowsForFile.length !== fNode.originalRowCount;
      const canPreserveOriginal =
        shouldEncodeBase64 &&
        Boolean(fNode.originalBase64) &&
        !fNode.isModified &&
        !hasRowEdits &&
        !rowCountChanged &&
        nodeSourceStd === effectiveStandard;

      if (shouldEncodeBase64) {
        const b64Content = canPreserveOriginal
          ? fNode.originalBase64.replace(/\s+/g, '')
          : encodeUtf8Base64(
              buildInnerFileHosoXml(fNode, rowsForFile, effectiveStandard, hosoFallback),
              false
            );
        fileHosoXmlList.push(
          `<FILEHOSO>\n` +
            `<LOAIHOSO>${fNode.loaiHoso}</LOAIHOSO>\n` +
            `<NOIDUNGFILE>${b64Content}</NOIDUNGFILE>\n` +
            `</FILEHOSO>`
        );
      } else {
        const rebuiltInnerXml = buildInnerFileHosoXml(
          fNode,
          rowsForFile,
          effectiveStandard,
          hosoFallback
        );
        const innerWithoutDecl = rebuiltInnerXml
          .replace(/^\s*<\?xml[^>]*\?>\s*/, '')
          .split(/\r?\n/)
          .map(line => `                        ${line}`)
          .join('\n');
        fileHosoXmlList.push(
          `                <FILEHOSO>\n` +
            `                    <LOAIHOSO>${fNode.loaiHoso}</LOAIHOSO>\n` +
            `                    <NOIDUNGFILE>\n${innerWithoutDecl}\n                    </NOIDUNGFILE>\n` +
            `                </FILEHOSO>`
        );
      }
    }

    if (fileHosoXmlList.length === 0) continue;

    const chuKyIndent = shouldEncodeBase64 ? '' : '    ';
    const hasCustomSig = Boolean(includeSig && sameStdSig && st?.rawChuKyDonViXml);
    const chuKyLine = hasCustomSig
      ? `${chuKyIndent}${st!.rawChuKyDonViXml!.trim()}`
      : `${chuKyIndent}<CHUKYDONVI />`;

    const xmlOut = shouldEncodeBase64
      ? `${bom}<?xml version="1.0" encoding="utf-8"?>\n` +
        `<GIAMDINHHS xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">\n` +
        `<THONGTINDONVI>\n` +
        `<MACSKCB>${escapeXmlText(doc.maCskcb)}</MACSKCB>\n` +
        `</THONGTINDONVI>\n` +
        `<THONGTINHOSO>\n` +
        `<NGAYLAP>${escapeXmlText(doc.ngayLap)}</NGAYLAP>\n` +
        `<SOLUONGHOSO>1</SOLUONGHOSO>\n` +
        `<DANHSACHHOSO>\n` +
        `<HOSO>\n${fileHosoXmlList.join('\n')}\n</HOSO>\n` +
        `</DANHSACHHOSO>\n` +
        `</THONGTINHOSO>\n` +
        `${chuKyLine}\n` +
        `</GIAMDINHHS>`
      : `${bom}<?xml version="1.0" encoding="utf-8"?>\n` +
        `<GIAMDINHHS>\n` +
        `    <THONGTINDONVI>\n` +
        `        <MACSKCB>${escapeXmlText(doc.maCskcb)}</MACSKCB>\n` +
        `    </THONGTINDONVI>\n` +
        `    <THONGTINHOSO>\n` +
        `        <NGAYLAP>${escapeXmlText(doc.ngayLap)}</NGAYLAP>\n` +
        `        <SOLUONGHOSO>1</SOLUONGHOSO>\n` +
        `        <DANHSACHHOSO>\n` +
        `            <HOSO>\n${fileHosoXmlList.join('\n')}\n            </HOSO>\n` +
        `        </DANHSACHHOSO>\n` +
        `    </THONGTINHOSO>\n` +
        `${chuKyLine}\n` +
        `</GIAMDINHHS>`;

    result.push({
      hosoIndex: hIdx,
      maLk,
      hoTen,
      fileName: candidateName,
      xml: xmlOut,
      isSigned: hasCustomSig,
    });
  }

  return result;
}

/**
 * Gop nhieu file XML 3176 da parse thanh 1 bo du lieu (danh so lai hosoIndex, rowId; hop nhat cot).
 */
export function mergeXml3176Docs(
  docs: Xml3176ParsedDoc[],
  mergedName?: string,
  auditConfig?: Xml3176AuditConfig
): Xml3176ParsedDoc {
  if (docs.length === 1) return docs[0];
  const base = docs[0];
  const tables = {} as Record<Xml3176TableId, Xml3176Row[]>;
  const tableColumns = {} as Record<Xml3176TableId, string[]>;
  for (const meta of XML3176_TABLES) {
    tables[meta.id] = [];
    tableColumns[meta.id] = [];
  }
  const hosoFiles: Xml3176FileHosoNode[][] = [];
  const hosoSignStates: Record<number, Xml3176HosoSignState> = {};

  for (const d of docs) {
    const offset = hosoFiles.length;
    for (const files of d.hosoFiles) {
      hosoFiles.push(files.map(f => ({ ...f, hosoIndex: f.hosoIndex + offset })));
    }
    for (const [k, st] of Object.entries(d.hosoSignStates)) {
      const ni = Number(k) + offset;
      hosoSignStates[ni] = { ...st, hosoIndex: ni };
    }
    for (const meta of XML3176_TABLES) {
      for (const r of d.tables[meta.id] || []) {
        const ni = r.hosoIndex + offset;
        tables[meta.id].push({
          ...r,
          hosoIndex: ni,
          rowId: `${meta.id}-H${ni}-F${r.fileHosoIndex}-R${r.rowId.split('-R').pop()}`,
        });
      }
      for (const c of d.tableColumns[meta.id] || []) {
        if (!tableColumns[meta.id].includes(c)) tableColumns[meta.id].push(c);
      }
    }
  }
  for (const meta of XML3176_TABLES) {
    if (tableColumns[meta.id].length === 0) tableColumns[meta.id] = [...meta.defaultFields];
  }

  const allSigned = hosoFiles.length > 0 && hosoFiles.every((_, i) => hosoSignStates[i]?.isSigned);
  const signature: Xml3176SignatureInfo = {
    ...base.signature,
    isSigned: allSigned && docs.every(d => d.signature.isSigned) ? base.signature.isSigned : false,
    signedHosoKey: undefined,
  };

  normalizePerPatientTableStts(tables);

  const mergedStandard: XmlStandardVersion = docs.some(d => d.detectedStandard === '3556') ? '3556' : '3176';
  const mergedReasons = Array.from(
    new Set(
      docs
        .filter(d => d.detectedStandard === mergedStandard && d.detectedStandardReason)
        .map(d => d.detectedStandardReason!)
    )
  );
  const merged: Xml3176ParsedDoc = {
    ...base,
    detectedStandard: mergedStandard,
    detectedStandardReason:
      mergedReasons.length > 0
        ? mergedReasons.join(' | ')
        : detectXmlStandardWithReason(tables, mergedName).reason,
    fileName: mergedName || `${docs.length} file XML gop`,
    soLuongHoSo: hosoFiles.length,
    signature,
    hosoSignStates,
    hosoFiles,
    tables,
    tableColumns,
    errors: [],
  };
  merged.errors = validateXml3176Doc(merged, mergedStandard, auditConfig);
  return merged;
}

function parseMoney3176(v: any, fallback = 0): number {
  if (v === null || v === undefined) return fallback;
  const s = String(v).trim().replace(/,/g, '.');
  if (!s) return fallback;
  const n = Number(s);
  return Number.isFinite(n) ? n : fallback;
}

function formatMoney3176(n: number): string {
  const rounded = Math.round((n + Number.EPSILON) * 100) / 100;
  if (Number.isInteger(rounded)) return String(rounded);
  return rounded.toFixed(2).replace(/\.?0+$/, '');
}

/**
 * Tự động tính toán & đồng bộ lại Thành tiền chi tiết (Bảng 2 XML2, Bảng 3 XML3)
 * và cộng dồn lên Tổng chi phí hồ sơ ở Bảng 1 (XML1: T_THUOC, T_VTYT, T_TONGCHI_BV, T_TONGCHI_BH, T_BHTT, T_BNCCT, T_BNTT, T_NGUONKHAC)
 */
export function recalculateXml3176HosoCosts(
  doc: Xml3176ParsedDoc,
  targetHosoIndices?: number[],
  standard?: XmlStandardVersion,
  auditConfig?: Xml3176AuditConfig
): { nextDoc: Xml3176ParsedDoc; updatedHosoCount: number } {
  const std: XmlStandardVersion = standard ?? doc.detectedStandard ?? '3176';
  const targetSet =
    targetHosoIndices && targetHosoIndices.length > 0
      ? new Set(targetHosoIndices)
      : new Set(doc.tables.XML1.map(r => r.hosoIndex));

  const nextXml2 = doc.tables.XML2.map(r => {
    if (!targetSet.has(r.hosoIndex)) return r;
    const f = { ...r.fields };
    const sl = parseMoney3176(f.SO_LUONG, 0);
    const dg = parseMoney3176(f.DON_GIA, 0);
    const tyleBh = parseMoney3176(f.TYLE_TT_BH, 100);
    const mucHuong = parseMoney3176(f.MUC_HUONG, 100);
    const nk = parseMoney3176(f.T_NGUONKHAC, 0);

    if (sl > 0 && dg > 0) {
      const ttBv = Math.round((sl * dg + Number.EPSILON) * 100) / 100;
      const ttBh = Math.round((sl * dg * (tyleBh / 100) + Number.EPSILON) * 100) / 100;
      const baseBh = Math.max(0, ttBh - nk);
      const bhtt = Math.round((baseBh * (mucHuong / 100) + Number.EPSILON) * 100) / 100;
      const bncct = Math.max(0, Math.round((baseBh - bhtt + Number.EPSILON) * 100) / 100);
      const bntt = Math.max(0, Math.round((ttBv - ttBh + Number.EPSILON) * 100) / 100);

      const origSnap: Record<string, string> = { ...(r.originalFields || {}) };
      for (const k of ['THANH_TIEN_BV', 'THANH_TIEN_BH', 'T_BHTT', 'T_BNCCT', 'T_BNTT']) {
        if (!(k in origSnap)) origSnap[k] = r.fields[k] ?? '';
      }
      f.THANH_TIEN_BV = formatMoney3176(ttBv);
      f.THANH_TIEN_BH = formatMoney3176(ttBh);
      f.T_BHTT = formatMoney3176(bhtt);
      f.T_BNCCT = formatMoney3176(bncct);
      f.T_BNTT = formatMoney3176(bntt);
      const edited = Array.from(
        new Set([...(r.editedFields || []), 'THANH_TIEN_BV', 'THANH_TIEN_BH', 'T_BHTT', 'T_BNCCT', 'T_BNTT'])
      );
      return { ...r, fields: f, editedFields: edited, originalFields: origSnap };
    }
    return r;
  });

  const nextXml3 = doc.tables.XML3.map(r => {
    if (!targetSet.has(r.hosoIndex)) return r;
    const f = { ...r.fields };
    const sl = parseMoney3176(f.SO_LUONG, 0);
    const dgBv = parseMoney3176(f.DON_GIA_BV, 0);
    const dgBh = parseMoney3176(f.DON_GIA_BH, dgBv);
    const tyleDv = parseMoney3176(f.TYLE_TT_DV, 100);
    const tyleBh = parseMoney3176(f.TYLE_TT_BH, 100);
    const mucHuong = parseMoney3176(f.MUC_HUONG, 100);
    const tTranTt = parseMoney3176(f.T_TRANTT, 0);
    const nk = parseMoney3176(f.T_NGUONKHAC, 0);

    if (sl > 0 && (dgBv > 0 || dgBh > 0)) {
      const effTyleDv = tyleDv > 0 && tyleDv < 100 ? tyleDv / 100 : 1;
      const effTyleBh = effTyleDv * (tyleBh > 0 && tyleBh < 100 ? tyleBh / 100 : 1);
      const ttBv = Math.round((sl * dgBv * effTyleDv + Number.EPSILON) * 100) / 100;
      let ttBh = Math.round((sl * dgBh * effTyleBh + Number.EPSILON) * 100) / 100;
      if (tTranTt > 0 && ttBh > tTranTt) ttBh = tTranTt;

      const baseBh = Math.max(0, ttBh - nk);
      const bhtt = Math.round((baseBh * (mucHuong / 100) + Number.EPSILON) * 100) / 100;
      const bncct = Math.max(0, Math.round((baseBh - bhtt + Number.EPSILON) * 100) / 100);
      const bntt = Math.max(0, Math.round((ttBv - ttBh + Number.EPSILON) * 100) / 100);

      const origSnap: Record<string, string> = { ...(r.originalFields || {}) };
      for (const k of ['THANH_TIEN_BV', 'THANH_TIEN_BH', 'T_BHTT', 'T_BNCCT', 'T_BNTT']) {
        if (!(k in origSnap)) origSnap[k] = r.fields[k] ?? '';
      }
      f.THANH_TIEN_BV = formatMoney3176(ttBv);
      f.THANH_TIEN_BH = formatMoney3176(ttBh);
      f.T_BHTT = formatMoney3176(bhtt);
      f.T_BNCCT = formatMoney3176(bncct);
      f.T_BNTT = formatMoney3176(bntt);
      const edited = Array.from(
        new Set([...(r.editedFields || []), 'THANH_TIEN_BV', 'THANH_TIEN_BH', 'T_BHTT', 'T_BNCCT', 'T_BNTT'])
      );
      return { ...r, fields: f, editedFields: edited, originalFields: origSnap };
    }
    return r;
  });

  let updatedHosoCount = 0;
  const nextHosoSignStates = { ...doc.hosoSignStates };

  const nextXml1 = doc.tables.XML1.map(r => {
    if (!targetSet.has(r.hosoIndex)) return r;
    const rows2 = nextXml2.filter(x => x.hosoIndex === r.hosoIndex);
    const rows3 = nextXml3.filter(x => x.hosoIndex === r.hosoIndex);
    if (rows2.length === 0 && rows3.length === 0) return r;

    let sumThuoc = 0;
    let sumVtyt = 0;
    let sumTtBv = 0;
    let sumTtBh = 0;
    let sumBhtt = 0;
    let sumBncct = 0;
    let sumBntt = 0;
    let sumNk = 0;

    for (const r2 of rows2) {
      const ttBv = parseMoney3176(r2.fields.THANH_TIEN_BV, 0);
      sumThuoc += ttBv;
      sumTtBv += ttBv;
      sumTtBh += parseMoney3176(r2.fields.THANH_TIEN_BH, 0);
      sumBhtt += parseMoney3176(r2.fields.T_BHTT, 0);
      sumBncct += parseMoney3176(r2.fields.T_BNCCT, 0);
      sumBntt += parseMoney3176(r2.fields.T_BNTT, 0);
      sumNk += parseMoney3176(r2.fields.T_NGUONKHAC, 0);
    }

    for (const r3 of rows3) {
      const ttBv = parseMoney3176(r3.fields.THANH_TIEN_BV, 0);
      const maNhom = (r3.fields.MA_NHOM || '').trim();
      const maVatTu = (r3.fields.MA_VAT_TU || '').trim();
      if (maNhom === '10' || maNhom === '11' || maVatTu !== '') {
        sumVtyt += ttBv;
      }
      sumTtBv += ttBv;
      sumTtBh += parseMoney3176(r3.fields.THANH_TIEN_BH, 0);
      sumBhtt += parseMoney3176(r3.fields.T_BHTT, 0);
      sumBncct += parseMoney3176(r3.fields.T_BNCCT, 0);
      sumBntt += parseMoney3176(r3.fields.T_BNTT, 0);
      sumNk += parseMoney3176(r3.fields.T_NGUONKHAC, 0);
    }

    const f = {
      ...r.fields,
      T_THUOC: std === '3556' ? '' : formatMoney3176(sumThuoc),
      T_VTYT: std === '3556' ? '' : formatMoney3176(sumVtyt),
      T_TONGCHI_BV: formatMoney3176(sumTtBv),
      T_TONGCHI_BH: formatMoney3176(sumTtBh),
      T_BHTT: formatMoney3176(sumBhtt),
      T_BNCCT: formatMoney3176(sumBncct),
      T_BNTT: formatMoney3176(sumBntt),
      T_NGUONKHAC: formatMoney3176(sumNk),
    };

    const origSnapXml1: Record<string, string> = { ...(r.originalFields || {}) };
    const xml1KeysToSnap = [
      'T_TONGCHI_BV',
      'T_TONGCHI_BH',
      'T_BHTT',
      'T_BNCCT',
      'T_BNTT',
      'T_NGUONKHAC',
      ...(std === '3176' ? ['T_THUOC', 'T_VTYT'] : []),
    ];
    for (const k of xml1KeysToSnap) {
      if (!(k in origSnapXml1)) origSnapXml1[k] = r.fields[k] ?? '';
    }

    const editedXml1 = Array.from(
      new Set([
        ...(r.editedFields || []),
        ...xml1KeysToSnap,
      ])
    );

    updatedHosoCount++;
    nextHosoSignStates[r.hosoIndex] = {
      ...(nextHosoSignStates[r.hosoIndex] || { hosoIndex: r.hosoIndex }),
      isSigned: false,
      isModified: true,
      signedXmlContent: undefined,
      rawChuKyDonViXml: undefined,
    };

    return { ...r, fields: f, editedFields: editedXml1, originalFields: origSnapXml1 };
  });

  const nextHosoFiles = doc.hosoFiles.map((files, hIdx) => {
    if (!targetSet.has(hIdx)) return files;
    return files.map(fn =>
      fn.loaiHoso === 'XML1' || fn.loaiHoso === 'XML2' || fn.loaiHoso === 'XML3'
        ? { ...fn, isModified: true }
        : fn
    );
  });

  const nextDoc: Xml3176ParsedDoc = {
    ...doc,
    tables: {
      ...doc.tables,
      XML1: nextXml1,
      XML2: nextXml2,
      XML3: nextXml3,
    },
    hosoFiles: nextHosoFiles,
    hosoSignStates: nextHosoSignStates,
    signature: { ...doc.signature, isSigned: false },
  };
  nextDoc.errors = validateXml3176Doc(nextDoc, std, auditConfig);

  return { nextDoc, updatedHosoCount };
}
