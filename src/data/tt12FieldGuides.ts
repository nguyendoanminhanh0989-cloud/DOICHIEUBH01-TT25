/**
 * DỮ LIỆU DIỄN GIẢI TỪNG TRƯỜNG BIỂU MẪU THÔNG TƯ 12/2026/TT-BTC (MẪU 01/DM → MẪU 06/DM)
 * VÀ BIỂU MẪU 01/BH (C79 & 7980a) — KÈM HÀM TẠO FILE EXCEL MẪU 2 SHEET:
 *  - Sheet 1: `Mau_Nhap_Lieu` (dòng tiêu đề chuẩn định dạng Text '@', sẵn sàng nhập liệu)
 *  - Sheet 2: `Huong_Dan` (bảng diễn giải đầy đủ STT, Chỉ tiêu, Định dạng, Kích thước, Diễn giải, Bắt buộc, Trùng, Ghi chú BS)
 */

import * as XLSX from 'xlsx';

export type Tt12GuideId =
  | 'BANG_1'
  | 'BANG_2'
  | 'BANG_3'
  | 'BANG_4'
  | 'BANG_5'
  | 'BANG_6'
  | 'MAU_01BH'
  | 'MAU_01BH_7980';

export interface Tt12FieldGuideItem {
  stt: number;
  field: string;
  dataType: 'Số' | 'Chuỗi';
  maxLength: string;
  description: string;
  required: 'REQUIRED' | 'OPTIONAL' | string;
  isUniqueKey?: boolean;
  extraNote?: string;
}

export interface Tt12TableGuideSpec {
  id: Tt12GuideId;
  group: 'DM_TT12' | 'MAU_01BH';
  sidebarLabel: string;
  shortSubtitle: string;
  title: string;
  fileName: string;
  fields: Tt12FieldGuideItem[];
}

export const TT12_FIELD_GUIDES: Tt12TableGuideSpec[] = [
  {
    id: 'BANG_1',
    group: 'DM_TT12',
    sidebarLabel: 'Mẫu số 01/DM',
    shortSubtitle: 'Bảng 1 — Khoa/Phòng',
    title: 'Mẫu số 01/DM (Bảng 1): Danh mục bộ phận chuyên môn (Khoa/Phòng)',
    fileName: 'FileMau_Bang1.xlsx',
    fields: [
      {
        stt: 1,
        field: 'STT',
        dataType: 'Số',
        maxLength: '3',
        description: 'Số thứ tự',
        required: 'REQUIRED',
      },
      {
        stt: 2,
        field: 'MA_KHOA',
        dataType: 'Chuỗi',
        maxLength: '50',
        description:
          'Mã khám bệnh, mã khoa theo danh mục dùng chung do Bộ Y tế ban hành.\n' +
          '- Bàn khám bệnh ngoại trú: ghi theo mã khám bệnh.\n' +
          '- Khoa lâm sàng, cận lâm sàng, dược, dinh dưỡng, chống nhiễm khuẩn: ghi theo mã khoa.\n' +
          '- Khoa gồm nhiều chuyên khoa: ghi ký tự "K" và lần lượt hai ký tự số của mã các khoa, ví dụ: Khoa Nội tiết – Dị ứng ghi "K0809".\n' +
          '- Đơn nguyên thuộc Khoa: ghi mã khoa, ký tự ".D" và hai ký tự số của mã khoa tương ứng với đơn nguyên, ví dụ: khoa Hồi sức cấp cứu có đơn nguyên Thận nhân tạo thì ghi "K02.D35".',
        required: 'REQUIRED',
        isUniqueKey: true,
        extraNote:
          '- Mã bàn khám chuyên khoa: ghi mã khám bệnh theo Phụ lục 2 Quyết định số 2010/QĐ-BYT.\n' +
          '- Mã khoa lâm sàng, cận lâm sàng, dược, dinh dưỡng, chống nhiễm khuẩn: ghi theo Phụ lục 6 Quyết định số 2010/QĐ-BYT.',
      },
      {
        stt: 3,
        field: 'TEN_KHOA',
        dataType: 'Chuỗi',
        maxLength: 'n',
        description:
          '- Bàn khám bệnh ngoại trú: ghi tên chuyên khoa tương ứng với mã bàn khám theo danh mục dùng chung do Bộ Y tế ban hành.\n' +
          '- Khoa lâm sàng, khoa cận lâm sàng/dược/dinh dưỡng/chống nhiễm khuẩn: ghi tên khoa theo quyết định được cấp có thẩm quyền phê duyệt.',
        required: 'REQUIRED',
      },
      {
        stt: 4,
        field: 'BAN_KHAM',
        dataType: 'Số',
        maxLength: '3',
        description: 'Số lượng bàn khám từng chuyên khoa hoặc khoa lâm sàng.',
        required:
          'Không bắt buộc đối với Khoa Dược/Dinh dưỡng/Chống nhiễm khuẩn hoặc khoa lâm sàng không có bàn khám chuyên khoa',
      },
      {
        stt: 5,
        field: 'GIUONG_PD',
        dataType: 'Số',
        maxLength: '5',
        description:
          '- Số giường bệnh nội trú tại từng bộ phận chuyên môn được cấp thẩm quyền phê duyệt tại thời điểm cấp giấy phép hoạt động hoặc văn bản điều chỉnh giấy phép hoạt động khi thay đổi quy mô giường bệnh.\n' +
          '- Số giường lưu tại nhà hộ sinh, trạm y tế xã, phòng khám đa khoa theo quy định tại khoản 2 Điều 77 Luật Khám bệnh, chữa bệnh.',
        required:
          'Không bắt buộc đối với Khoa khám bệnh, Khoa Dược/Dinh dưỡng/Chống nhiễm khuẩn',
        extraNote:
          '- Trường hợp khai báo thông tin số giường lưu của Trạm y tế, điểm trạm thì MA_KHOA ghi "TYT", TEN_KHOA ghi "Trạm y tế", GIUONG_PD, GIUONG_TK ghi số giường phê duyệt của cấp có thẩm quyền và giường thực kê, các chỉ tiêu khác để trống.\n' +
          '- Trường hợp khai báo thông tin số giường lưu, giường nội trú của Phòng khám đa khoa khu vực thì MA_KHOA ghi lần lượt "LKV", "GKV"; GIUONG_PD, GIUONG_TK ghi số giường phê duyệt của cấp có thẩm quyền và giường thực kê, các chỉ tiêu khác để trống.',
      },
      {
        stt: 6,
        field: 'GIUONG_TK',
        dataType: 'Số',
        maxLength: '5',
        description: 'Tổng số giường bệnh thực tế tại từng khoa.',
        required:
          'Không bắt buộc đối với Khoa khám bệnh, Khoa Dược/Dinh dưỡng/Chống nhiễm khuẩn',
        extraNote:
          'GIUONG_TK đúng với số giường bệnh được phê duyệt hoặc số giường thay đổi quy mô theo đúng quy định tại khoản 3 Điều 67 Nghị định số 96/2023/NĐ-CP (tổng số giường thực kê thay đổi so với tổng giường phê duyệt dưới 10% và không vượt quá 30 giường).',
      },
      {
        stt: 7,
        field: 'GIUONG_HSTC',
        dataType: 'Số',
        maxLength: '3',
        description:
          'Số giường hồi sức tích cực đủ điều kiện theo quy định của Bộ Y tế.',
        required:
          'Không bắt buộc đối với khoa lâm sàng không có giường HSTC đủ điều kiện theo quy định của Bộ Y tế',
      },
      {
        stt: 8,
        field: 'GIUONG_HSCC',
        dataType: 'Số',
        maxLength: '3',
        description:
          'Số giường hồi sức cấp cứu đủ điều kiện theo quy định của Bộ Y tế.',
        required:
          'Không bắt buộc đối với khoa lâm sàng không có giường HSCC đủ điều kiện theo quy định của Bộ Y tế',
      },
      {
        stt: 9,
        field: 'TU_NGAY',
        dataType: 'Chuỗi',
        maxLength: '8',
        description:
          '- Trường hợp tạo lập danh mục sau khi ký hợp đồng lần đầu: ghi ngày hợp đồng có hiệu lực.\n' +
          '- Trường hợp cập nhật, điều chỉnh trong quá trình thực hiện hợp đồng: ghi thời điểm gửi văn bản thông báo đến cơ quan bảo hiểm xã hội hoặc ngày cơ sở khám bệnh, chữa bệnh đề nghị trên văn bản thông báo nếu thời điểm đề nghị áp dụng sau ngày nhận được văn bản, định dạng gồm 8 ký tự (4 ký tự năm + 2 ký tự tháng + 2 ký tự ngày).',
        required: 'REQUIRED',
      },
      {
        stt: 10,
        field: 'DEN_NGAY',
        dataType: 'Chuỗi',
        maxLength: '8',
        description:
          'Chỉ ghi khi cập nhật, điều chỉnh bàn khám, giường bệnh trong khoa hoặc khoa dừng hoạt động: ghi thời điểm ngừng áp dụng, định dạng gồm 8 ký tự (4 ký tự năm + 2 ký tự tháng + 2 ký tự ngày).',
        required: 'OPTIONAL',
        extraNote:
          '- Trường hợp có thay đổi thông tin danh mục: cơ sở KCB gửi bảng cập nhật gồm 02 dòng dữ liệu, trong đó dòng thứ nhất ghi thông tin cũ và DEN_NGAY là ngày ngừng áp dụng, dòng thứ 2 ghi thông tin thay đổi và TU_NGAY là ngày bắt đầu áp dụng, để trống chỉ tiêu DEN_NGAY.\n' +
          '- Trường hợp ngừng hiệu lực: cơ sở KCB cập nhật DEN_NGAY của danh mục => đồng bộ trạng thái sang PM Giám định; cơ sở KCB không được hiệu chỉnh thông tin đối với danh mục đã hết hiệu lực.',
      },
      {
        stt: 11,
        field: 'MA_CSKCB',
        dataType: 'Chuỗi',
        maxLength: '5',
        description: 'Mã cơ sở khám bệnh, chữa bệnh',
        required: 'REQUIRED',
        isUniqueKey: true,
      },
    ],
  },
  {
    id: 'BANG_2',
    group: 'DM_TT12',
    sidebarLabel: 'Mẫu số 02/DM',
    shortSubtitle: 'Bảng 2 — Nhân lực KCB',
    title: 'Mẫu số 02/DM (Bảng 2): Danh mục nhân lực khám bệnh, chữa bệnh',
    fileName: 'FileMau_Bang2.xlsx',
    fields: [
      {
        stt: 1,
        field: 'STT',
        dataType: 'Số',
        maxLength: '10',
        description: 'Số thứ tự',
        required: 'REQUIRED',
      },
      {
        stt: 2,
        field: 'MA_KHOA',
        dataType: 'Chuỗi',
        maxLength: '100',
        description:
          '- Người được phân công khám bệnh tại Khoa khám bệnh: ghi mã khám bệnh theo danh mục dùng chung do Bộ Y tế ban hành.\n' +
          '- Người được phân công làm việc tại khoa lâm sàng, cận lâm sàng, dinh dưỡng, dược, chống nhiễm khuẩn: ghi mã khoa theo danh mục dùng chung do Bộ Y tế ban hành. Trường hợp được phân công làm việc tại nhiều khoa: ghi lần lượt mã từng khoa, cách nhau bằng dấu chấm phẩy ";", trong đó mã khoa đầu tiên là khoa quản lý người làm việc.\n' +
          '- Trường hợp được phân công làm việc tại khoa lâm sàng hoặc cận lâm sàng và khám bệnh luân phiên tại Khoa khám bệnh: ghi lần lượt mã khoa lâm sàng hoặc cận lâm sàng và mã bàn khám, cách nhau bằng dấu chấm phẩy ";".\n' +
          '- Người hành nghề làm việc tại các phòng, bộ phận khác (phòng Kế hoạch tổng hợp, Tổ chức cán bộ...) đồng thời được phân công khám bệnh tại Khoa khám bệnh hoặc làm việc tại khoa lâm sàng, cận lâm sàng, dược, dinh dưỡng, chống nhiễm khuẩn: ghi mã khoa theo nơi được phân công khám bệnh hoặc làm việc.\n' +
          '- Người làm việc khác tại Khoa khám bệnh (điều dưỡng, kỹ thuật y...): ghi "K01".',
        required: 'Không bắt buộc đối với VI_TRI = 4',
        extraNote:
          '- Mã bàn khám chuyên khoa: ghi mã khám bệnh theo Phụ lục 2 Quyết định số 2010/QĐ-BYT.\n' +
          '- Mã khoa lâm sàng, cận lâm sàng, dược, dinh dưỡng, chống nhiễm khuẩn: ghi theo Phụ lục 6 Quyết định số 2010/QĐ-BYT.',
      },
      {
        stt: 3,
        field: 'TEN_KHOA',
        dataType: 'Chuỗi',
        maxLength: 'n',
        description:
          '- Người được phân công khám bệnh tại Khoa khám bệnh: ghi tên chuyên khoa khám bệnh tương ứng với mã bàn khám theo danh mục dùng chung do Bộ Y tế ban hành.\n' +
          '- Người được phân công làm việc tại khoa lâm sàng, cận lâm sàng, dinh dưỡng, dược, chống nhiễm khuẩn: ghi tên khoa theo quyết định được cấp có thẩm quyền phê duyệt. Trường hợp được phân công làm việc tại nhiều khoa: ghi lần lượt tên từng khoa, cách nhau bằng dấu chấm phẩy ";", trong đó tên khoa đầu tiên là khoa quản lý người làm việc.\n' +
          '- Trường hợp được phân công làm việc tại khoa lâm sàng hoặc cận lâm sàng và khám bệnh luân phiên tại Khoa khám bệnh: ghi lần lượt tên khoa lâm sàng hoặc cận lâm sàng và tên bàn khám, cách nhau bằng dấu chấm phẩy ";".\n' +
          '- Người hành nghề làm việc tại các phòng, bộ phận khác (phòng Kế hoạch tổng hợp, Tổ chức cán bộ...) đồng thời được phân công khám bệnh tại Khoa khám bệnh hoặc làm việc tại khoa lâm sàng, cận lâm sàng, dược, dinh dưỡng, chống nhiễm khuẩn: ghi tên khoa theo nơi được phân công khám bệnh hoặc làm việc.\n' +
          '- Người làm việc khác tại Khoa khám bệnh (điều dưỡng, kỹ thuật viên...): ghi "Khoa khám bệnh".',
        required: 'Không bắt buộc đối với VI_TRI = 4',
        extraNote:
          '- Tên bàn khám chuyên khoa: ghi tên khám bệnh tương ứng với mã bàn khám theo Phụ lục 2 Quyết định số 2010/QĐ-BYT.\n' +
          '- Trùng khớp với thông tin đăng tải trên cổng thông tin điện tử hoặc trang tin điện tử của cơ quan cấp giấy phép hoạt động.',
      },
      {
        stt: 4,
        field: 'HO_TEN',
        dataType: 'Chuỗi',
        maxLength: '250',
        description: 'Họ và tên',
        required: 'REQUIRED',
        extraNote:
          'Trùng khớp với thông tin đăng tải trên cổng thông tin điện tử hoặc trang tin điện tử của cơ quan cấp giấy phép hoạt động.',
      },
      {
        stt: 5,
        field: 'GIOI_TINH',
        dataType: 'Số',
        maxLength: '1',
        description: 'Giới tính (1: Nam; 2: Nữ; 3: Chưa xác định)',
        required: 'REQUIRED',
      },
      {
        stt: 6,
        field: 'SO_DINH_DANH',
        dataType: 'Chuỗi',
        maxLength: '15',
        description: 'Số căn cước công dân hoặc số định danh cá nhân trên thẻ căn cước',
        required: 'REQUIRED',
        isUniqueKey: true,
        extraNote: 'Trường hợp là người nước ngoài: ghi số hộ chiếu',
      },
      {
        stt: 7,
        field: 'CHUCDANH_NN',
        dataType: 'Chuỗi',
        maxLength: '2',
        description:
          'Cách ghi "1": Bác sỹ; "2": Y sỹ; "3": Điều dưỡng; "4": Hộ sinh; "5": Kỹ thuật y; "6": Cử nhân tâm lý lâm sàng; "7": Lương y; "8": Dược sỹ; "9": người tham gia vào quá trình khám bệnh, chữa bệnh nhưng không cần phải cấp giấy phép hành nghề.',
        required: 'Không bắt buộc với VI_TRI = 4',
        extraNote:
          'Trùng khớp với thông tin đăng tải trên cổng thông tin điện tử hoặc trang tin điện tử của cơ quan cấp giấy phép hoạt động.',
      },
      {
        stt: 8,
        field: 'VI_TRI',
        dataType: 'Chuỗi',
        maxLength: '5',
        description:
          'Cách ghi "1": người chịu trách nhiệm chuyên môn;\n' +
          '"2": Trưởng khoa/ Trưởng đơn nguyên/người phụ trách phòng khám chuyên khoa đối với cơ sở khám bệnh, chữa bệnh có hình thức tổ chức là phòng khám liên chuyên khoa;\n' +
          '"3": người chịu trách nhiệm chuyên môn kiêm Trưởng khoa;\n' +
          '"4": Người đứng đầu cơ sở khám bệnh, chữa bệnh hoặc người được người đứng đầu cơ sở khám bệnh, chữa bệnh ủy quyền ký giấy chuyển tuyến khám bệnh, chữa bệnh, giấy ra viện, giấy hẹn khám lại;\n' +
          '"5": Người hành nghề được giao phụ trách khoa trong trường hợp không có trưởng khoa;\n' +
          '"6": Người được ủy quyền chịu trách nhiệm chuyên môn kỹ thuật theo khoản 11 Điều 27 Nghị định số 96/2023/NĐ-CP.',
        required: 'REQUIRED',
        extraNote:
          'Trùng khớp với thông tin đăng tải trên cổng thông tin điện tử hoặc trang tin điện tử của cơ quan cấp giấy phép hoạt động.',
      },
      {
        stt: 9,
        field: 'MACCHN',
        dataType: 'Chuỗi',
        maxLength: '250',
        description:
          'Số, ký hiệu của giấy phép hành nghề, ghi đối với các chức danh chuyên môn phải có giấy phép hành nghề.',
        required: 'Không bắt buộc đối với CHUCDANH_NN = 8 hoặc 9 hoặc VI_TRI = 4',
        extraNote:
          'Trùng khớp với thông tin đăng tải trên cổng thông tin điện tử hoặc trang tin điện tử của cơ quan cấp giấy phép hoạt động.',
      },
      {
        stt: 10,
        field: 'NGAYCAP_CCHN',
        dataType: 'Chuỗi',
        maxLength: '8',
        description:
          'Thời điểm cấp giấy phép hành nghề, ghi theo định dạng 8 ký tự (4 ký tự năm + 2 ký tự tháng + 2 ký tự ngày), ghi đối với các chức danh chuyên môn phải có giấy phép hành nghề.',
        required: 'Không bắt buộc đối với CHUCDANH_NN = 8 hoặc 9 hoặc VI_TRI = 4',
      },
      {
        stt: 11,
        field: 'NOICAP_CCHN',
        dataType: 'Chuỗi',
        maxLength: '250',
        description:
          'Tên cơ quan cấp giấy phép hành nghề, ghi đối với các chức danh chuyên môn phải có giấy phép hành nghề.',
        required: 'Không bắt buộc đối với CHUCDANH_NN = 8 hoặc 9 hoặc VI_TRI = 4',
      },
      {
        stt: 12,
        field: 'PHAMVI_CM',
        dataType: 'Chuỗi',
        maxLength: '15',
        description:
          'Phạm vi hành nghề theo giấy phép hành nghề và các quyết định điều chỉnh phạm vi hành nghề (nếu có), trường hợp phạm vi hành nghề gồm nhiều chuyên khoa thì ghi đầy đủ các chuyên khoa cách nhau bằng dấu chấm phẩy ";"... Lưu ý: vẫn mã hóa theo phụ lục CV 2148, ví dụ: BS phạm vi KBCB Nội khoa thì ghi 102.',
        required: 'Không bắt buộc đối với CHUCDANH_NN = 8 hoặc 9 hoặc VI_TRI = 4',
        extraNote:
          '- Mã phạm vi hành nghề đối chiếu bằng mã Danh mục mã phạm vi hành nghề.\n' +
          '- Trùng khớp với thông tin đăng tải trên cổng thông tin điện tử hoặc trang tin điện tử của cơ quan cấp giấy phép hoạt động.',
      },
      {
        stt: 13,
        field: 'PHAMVI_CMBS',
        dataType: 'Chuỗi',
        maxLength: '50',
        description:
          'Ngày và số, ký hiệu của các quyết định điều chỉnh phạm vi hành nghề, ghi theo định dạng YYYYMMDD_Z (trong đó YYYYMMDD là 4 ký tự năm + 2 ký tự tháng + 2 ký tự ngày, Z là số, ký hiệu của quyết định).\n' +
          'Trường hợp có nhiều quyết định bổ sung ghi cách nhau bằng dấu chấm phẩy ";".',
        required: 'OPTIONAL',
        extraNote:
          'Trùng khớp với thông tin đăng tải trên cổng thông tin điện tử hoặc trang tin điện tử của cơ quan cấp giấy phép hoạt động.',
      },
      {
        stt: 14,
        field: 'DVKT_KHAC',
        dataType: 'Chuỗi',
        maxLength: 'n',
        description:
          'Mã dịch vụ kỹ thuật được người chịu trách nhiệm chuyên môn kỹ thuật phân công thực hiện ngoài phạm vi hoạt động chuyên môn ghi trên giấy phép hành nghề và quyết định điều chỉnh phạm vi hành nghề;\n' +
          'kỹ thuật do người chịu trách nhiệm chuyên môn kỹ thuật phân công thực hiện đối với người tham gia vào quá trình khám bệnh, chữa bệnh nhưng không cần phải cấp giấy phép hành nghề:\n' +
          'ghi 07 ký tự đầu của mã dịch vụ kỹ thuật theo danh mục dùng chung do Bộ Y tế ban hành.\n' +
          'Trường hợp thực hiện nhiều dịch vụ kỹ thuật ghi các mã cách nhau bằng dấu chấm phẩy ";".',
        required: 'OPTIONAL',
        extraNote:
          '- Trùng khớp với thông tin đăng tải trên cổng thông tin điện tử hoặc trang tin điện tử của cơ quan cấp giấy phép hoạt động.\n' +
          '- Người hành nghề được phân công thực hiện nhiều DVKT cùng nhóm của chuyên khoa khác chuyên khoa ghi trên CCHN và QĐ bổ sung: ghi theo mã nhóm DVKT (VD: siêu âm chẩn đoán ghi "18A.1", phẫu thuật nội soi tiết niệu ghi "27Đ.1;27Đ.2;27Đ.3...").',
      },
      {
        stt: 15,
        field: 'VB_PHANCONG',
        dataType: 'Chuỗi',
        maxLength: '50',
        description:
          'Ngày và số, ký hiệu của văn bản phân công thực hiện dịch vụ kỹ thuật ngoài phạm vi hành nghề trên Giấy phép hành nghề và quyết định điều chỉnh phạm vi hành nghề hoặc văn bản phân công của người chịu trách nhiệm chuyên môn kỹ thuật đối với người thực hiện dịch vụ kỹ thuật nhưng không cần phải cấp Giấy phép hành nghề, ghi theo định dạng YYYYMMDD_Z (trong đó YYYYMMDD là 4 ký tự năm + 2 ký tự tháng + 2 ký tự ngày, Z là số, ký hiệu của văn bản). Trường hợp có nhiều quyết định phân công thì các quyết định cách nhau bởi dấu chấm phẩy ";".',
        required: 'OPTIONAL',
      },
      {
        stt: 16,
        field: 'THOIGIAN_DK',
        dataType: 'Số',
        maxLength: '1',
        description:
          '- Thời gian đăng ký hành nghề (1: toàn thời gian; 2: không toàn thời gian).\n' +
          '- Người hành nghề đã đăng ký hành nghề tại một cơ sở khám bệnh, chữa bệnh khi thực hiện việc khám bệnh, chữa bệnh theo hợp đồng giữa các cơ sở khám bệnh, chữa bệnh với nhau thì không ghi các chỉ tiêu 16, 17 và 18.',
        required: 'Không bắt buộc đối với trường hợp QD_CGKT có thông tin',
        extraNote:
          'Trùng khớp với thông tin đăng tải trên cổng thông tin điện tử hoặc trang tin điện tử của cơ quan cấp giấy phép hoạt động.',
      },
      {
        stt: 17,
        field: 'THOIGIAN_NGAY',
        dataType: 'Chuỗi',
        maxLength: '200',
        description:
          'Thời gian làm việc ghi theo thời gian đăng ký hành nghề đăng tải trên Cổng thông tin điện tử của Bộ Y tế hoặc Trang thông tin điện tử của Sở Y tế, không ghi thời gian trực:\n' +
          '- Định dạng: HHMM-HHMM (HH là giờ, MM là phút). Ví dụ: làm việc từ 8 giờ đến 12 giờ thì ghi "0800-1200".\n' +
          '- Trường hợp thời gian làm việc của các ngày trong tuần khác nhau hoặc các khoảng thời gian làm việc không liên tục trong ngày thì ghi lần lượt từng khoảng thời gian làm việc của từng ngày. Ví dụ: thứ 2 làm việc từ 8 giờ đến 15 giờ, thứ 3 làm việc từ 7 giờ đến 11 giờ, thứ 4 làm việc từ 8 giờ đến 11 giờ và từ 14 giờ đến 17 giờ thì ghi là "T20800-1500;T30700-1100;T40800-1100;T41400-1700".\n' +
          '- Người tham gia vào quá trình khám bệnh, chữa bệnh nhưng không phải cấp giấy phép hành nghề: ghi theo phân công của người chịu trách nhiệm chuyên môn.',
        required: 'Không bắt buộc đối với trường hợp QD_CGKT có thông tin',
        extraNote:
          'Trùng khớp với thông tin đăng tải trên cổng thông tin điện tử hoặc trang tin điện tử của cơ quan cấp giấy phép hoạt động.',
      },
      {
        stt: 18,
        field: 'THOIGIAN_TUAN',
        dataType: 'Chuỗi',
        maxLength: '200',
        description:
          'Ngày làm việc trong tuần ghi theo thời gian đăng ký hành nghề đăng tải trên Cổng thông tin điện tử của Bộ Y tế hoặc Trang thông tin điện tử của Sở Y tế, không ghi thời gian trực:\n' +
          '- Cách ghi gồm 02 ký tự là chữ "T" và số tương ứng, riêng Chủ nhật là "CN". Ví dụ: chỉ làm việc các ngày thứ 2, thứ 3, thứ 5 thì ghi "T2T3T5".\n' +
          '- Người tham gia vào quá trình khám bệnh, chữa bệnh nhưng không phải cấp giấy phép hành nghề: ghi theo phân công của người chịu trách nhiệm chuyên môn.',
        required: 'Không bắt buộc đối với trường hợp QD_CGKT có thông tin',
        extraNote:
          'Trùng khớp với thông tin đăng tải trên cổng thông tin điện tử hoặc trang tin điện tử của cơ quan cấp giấy phép hoạt động.',
      },
      {
        stt: 19,
        field: 'CSKCB_KHAC',
        dataType: 'Chuỗi',
        maxLength: '30',
        description:
          'Mã các cơ sở khám bệnh, chữa bệnh khác nơi người hành nghề đăng ký làm việc (nếu có), các mã cơ sở khám bệnh, chữa bệnh cách nhau bằng dấu chấm phẩy ";".',
        required: 'OPTIONAL',
        extraNote:
          'Trùng khớp với thông tin đăng tải trên cổng thông tin điện tử hoặc trang tin điện tử của cơ quan cấp giấy phép hoạt động.',
      },
      {
        stt: 20,
        field: 'CSKCB_CGKT',
        dataType: 'Chuỗi',
        maxLength: '5',
        description:
          '- Mã cơ sở khám bệnh, chữa bệnh chuyển giao dịch vụ kỹ thuật (nếu có).\n' +
          '- Cơ sở khám bệnh, chữa bệnh chuyển giao dịch vụ kỹ thuật không ghi chỉ tiêu này.',
        required: 'OPTIONAL',
      },
      {
        stt: 21,
        field: 'QD_CGKT',
        dataType: 'Chuỗi',
        maxLength: '50',
        description:
          '- Ngày và số, ký hiệu của văn bản giao thực hiện chuyển giao kỹ thuật của người chịu trách nhiệm chuyên môn kỹ thuật của cơ sở khám bệnh, chữa bệnh nơi chuyển giao kỹ thuật, ghi theo định dạng YYYYMMDD_Z (trong đó YYYYMMDD là 4 ký tự năm + 2 ký tự tháng + 2 ký tự ngày, Z là số, ký hiệu quyết định).\n' +
          '- Cơ sở khám bệnh, chữa bệnh chuyển giao dịch vụ kỹ thuật không ghi chỉ tiêu này.',
        required: 'OPTIONAL',
      },
      {
        stt: 22,
        field: 'TU_NGAY',
        dataType: 'Chuỗi',
        maxLength: '8',
        description:
          '- Trường hợp tạo lập danh mục sau khi ký hợp đồng lần đầu: ghi ngày hợp đồng có hiệu lực.\n' +
          '- Trường hợp cập nhật, điều chỉnh trong quá trình thực hiện hợp đồng: ghi thời điểm gửi văn bản thông báo đến cơ quan bảo hiểm xã hội hoặc ngày cơ sở khám bệnh, chữa bệnh đề nghị trên văn bản thông báo nếu thời điểm đề nghị áp dụng sau ngày nhận được văn bản, định dạng gồm 8 ký tự (4 ký tự năm + 2 ký tự tháng + 2 ký tự ngày).',
        required: 'REQUIRED',
      },
      {
        stt: 23,
        field: 'DEN_NGAY',
        dataType: 'Chuỗi',
        maxLength: '8',
        description:
          'Chỉ ghi khi cập nhật, điều chỉnh thông tin của nhân lực khám bệnh, chữa bệnh hoặc ngừng khám bệnh, chữa bệnh: ghi thời điểm ngừng áp dụng, định dạng gồm 8 ký tự (4 ký tự năm + 2 ký tự tháng + 2 ký tự ngày).',
        required: 'OPTIONAL',
        extraNote:
          '- Trường hợp có thay đổi thông tin danh mục: cơ sở KCB gửi bảng cập nhật gồm 02 dòng dữ liệu, trong đó dòng thứ nhất ghi thông tin cũ và DEN_NGAY là ngày ngừng áp dụng, dòng thứ 2 ghi thông tin thay đổi và TU_NGAY là ngày bắt đầu áp dụng, để trống chỉ tiêu DEN_NGAY.\n' +
          '- Trường hợp ngừng hiệu lực: cơ sở KCB cập nhật DEN_NGAY của danh mục => đồng bộ trạng thái sang PM Giám định; cơ sở KCB không được hiệu chỉnh thông tin đối với danh mục đã hết hiệu lực.',
      },
      {
        stt: 24,
        field: 'MA_CSKCB',
        dataType: 'Chuỗi',
        maxLength: '5',
        description: 'Mã cơ sở khám bệnh, chữa bệnh',
        required: 'REQUIRED',
        isUniqueKey: true,
      },
    ],
  },
  {
    id: 'BANG_3',
    group: 'DM_TT12',
    sidebarLabel: 'Mẫu số 03/DM',
    shortSubtitle: 'Bảng 3 — Thuốc / Máu',
    title: 'Mẫu số 03/DM (Bảng 3): Danh mục thuốc, máu, chế phẩm máu',
    fileName: 'FileMau_Bang3.xlsx',
    fields: [
      {
        stt: 1,
        field: 'STT',
        dataType: 'Số',
        maxLength: '6',
        description: 'Số thứ tự',
        required: 'REQUIRED',
      },
      {
        stt: 2,
        field: 'MA_THUOC',
        dataType: 'Chuỗi',
        maxLength: '255',
        description: 'Mã thuốc, máu, chế phẩm máu ghi theo hướng dẫn tại Quyết định số 3176/QĐ-BYT của Bộ Y tế',
        required: 'REQUIRED',
        isUniqueKey: true,
        extraNote:
          'Ghi mã hoạt chất theo quy định tại Bộ mã danh mục dùng chung do Bộ Y tế ban hành.\nLưu ý:\n' +
          '- Đối với thuốc do cơ sở KCB tự bào chế, pha chế: ghi mã thuốc gồm mã các hoạt chất/thành phần, cách nhau bằng dấu cộng "+";\n' +
          '- Khí oxy: ghi mã "40.17"; khí NO: ghi mã "40.573";\n' +
          '- Máu và chế phẩm của máu: Ghi theo mã danh mục dùng chung do Bộ trưởng Bộ Y tế ban hành;\n' +
          '- Đối với máu và chế phẩm có xét nghiệm kháng thể bất thường: ghi thêm "KT"; xét nghiệm NAT: ghi thêm "NAT"; cả hai ghi "KTNAT".\n' +
          '- Chi phí bao bì thuốc thang: BB.XXXXX (XXXXX là mã cơ sở).\n' +
          '- Thuốc ngoài danh mục BHYT ghi YYYY.SĐK.',
      },
      {
        stt: 3,
        field: 'TEN_HOAT_CHAT',
        dataType: 'Chuỗi',
        maxLength: '1024',
        description:
          '- Tên hoạt chất hoặc thành phần;\n' +
          '- Đối với thuốc tự bào chế, pha chế: ghi các hoạt chất/thành phần, cách nhau bằng dấu phẩy ",".\n' +
          '- Đối với máu, chế phẩm máu: không ghi chỉ tiêu này.',
        required: 'REQUIRED',
        extraNote: '- Tên hoạt chất hoặc thành phần ghi theo kết quả trúng thầu hoặc quyết định mua sắm...',
      },
      {
        stt: 4,
        field: 'TEN_THUOC',
        dataType: 'Chuỗi',
        maxLength: '1024',
        description:
          '- Tên thuốc ghi theo hướng dẫn tại Quyết định số 3176/QĐ-BYT của Bộ Y tế.\n' +
          '- Tên máu, chế phẩm máu: ghi theo quy định của Bộ Y tế.',
        required: 'REQUIRED',
        extraNote:
          'Ghi tên thuốc theo đúng tên thuốc được Cục Quản lý Dược/Y dược cổ truyền cấp số đăng ký.\n' +
          'Trường hợp tự bào chế thì ghi theo hồ sơ được phê duyệt.',
      },
      {
        stt: 5,
        field: 'DON_VI_TINH',
        dataType: 'Chuỗi',
        maxLength: '50',
        description: 'Đơn vị tính',
        required: 'REQUIRED',
      },
      {
        stt: 6,
        field: 'HAM_LUONG',
        dataType: 'Chuỗi',
        maxLength: '1024',
        description:
          '- Hàm lượng của thuốc hoặc thể tích của máu, chế phẩm máu.\n' +
          '- Đối với các loại khí y tế, vị thuốc cổ truyền: không ghi chỉ tiêu này.',
        required: 'Không bắt buộc với MA_THUOC = 40.17 hoặc 40.573; hoặc LOAI_THUOC = 3 hoặc 7',
        isUniqueKey: true,
        extraNote:
          '- Ghi hàm lượng của thuốc được cấp GĐKLH.\n' +
          '- Nhiều hoạt chất ghi cách nhau dấu "+".\n' +
          '- Vị thuốc/bài thuốc ghi đầy đủ khối lượng từng dược liệu cách nhau dấu "+".\n' +
          '- Một SĐK cho nhiều quy cách: ghi hàm lượng X thể tích (VD: 20%X100ml).',
      },
      {
        stt: 7,
        field: 'DUONG_DUNG',
        dataType: 'Chuỗi',
        maxLength: '255',
        description:
          '- Đường dùng của thuốc hoặc máu, chế phẩm máu.\n' +
          '- Trường hợp thuốc có nhiều đường dùng thì ghi các dòng thông tin của thuốc tương ứng với mỗi đường dùng.',
        required: 'REQUIRED',
      },
      {
        stt: 8,
        field: 'MA_DUONG_DUNG',
        dataType: 'Chuỗi',
        maxLength: '10',
        description:
          '- Mã đường dùng theo danh mục dùng chung do Bộ Y tế ban hành.\n' +
          '- Trường hợp thuốc có nhiều đường dùng thì ghi các dòng thông tin của thuốc tương ứng với mỗi đường dùng.',
        required: 'REQUIRED',
        isUniqueKey: true,
      },
      {
        stt: 9,
        field: 'DANG_BAO_CHE',
        dataType: 'Chuỗi',
        maxLength: '1024',
        description:
          '- Dạng bào chế của thuốc ghi theo hướng dẫn tại Quyết định số 3176/QĐ-BYT.\n' +
          '- Đối với máu, chế phẩm máu: không ghi chỉ tiêu này.',
        required: 'Không bắt buộc đối với LOAI_THUOC = 9 hoặc 10',
        extraNote: 'Ghi dạng bào chế của thuốc theo thông tin cấp phép lưu hành hoặc tự bào chế được phê duyệt.',
      },
      {
        stt: 10,
        field: 'SO_DANG_KY',
        dataType: 'Chuỗi',
        maxLength: '1024',
        description: 'Số đăng ký ghi theo hướng dẫn tại Quyết định số 3176/QĐ-BYT',
        required: 'Không bắt buộc với LOAI_THUOC = 8 hoặc 9',
        isUniqueKey: true,
        extraNote:
          'Ghi số đăng ký lưu hành do Cục QLD cấp.\n' +
          '- Dược liệu nhập khẩu: ghi số C/O.\n' +
          '- Dược liệu trong nước: ghi số GACP.\n' +
          '- Khí oxy/NO/Máu không bắt buộc.\n' +
          '- Tự bào chế: HD/CP/VT/DL.Mã_Cơ_Sở.Năm.STT (VD: CP.19010.15.3).\n' +
          '- Chưa GĐKLH nhưng có giấy phép nhập khẩu: KD.YYYY.X.S.',
      },
      {
        stt: 11,
        field: 'SO_LUONG',
        dataType: 'Số',
        maxLength: '10',
        description: 'Số lượng ghi theo kết quả trúng thầu hoặc hình thức mua sắm khác',
        required: 'REQUIRED',
        extraNote:
          '- Ghi số lượng thuốc tương ứng với các hình thức mua sắm.\n' +
          '- Trường hợp điều tiết, điều chuyển thuốc: ghi số lượng điều tiết, điều chuyển.',
      },
      {
        stt: 12,
        field: 'DON_GIA',
        dataType: 'Số',
        maxLength: '15',
        description:
          '- Đơn giá ghi theo kết quả trúng thầu hoặc hình thức mua sắm khác, tương ứng với đơn vị tính.\n' +
          '- Đối với thuốc do cơ sở khám bệnh, chữa bệnh tự bào chế, chế biến: là giá do cơ sở khám bệnh, chữa bệnh xây dựng và phê duyệt.',
        required: 'REQUIRED',
        isUniqueKey: true,
        extraNote:
          'Trường hợp thay đổi DON_GIA, cơ sở KCB cập nhật dòng dữ liệu mới trong đó chỉ tiêu SO_LUONG ghi số lượng thuốc áp dụng theo DON_GIA mới, dòng dữ liệu với DON_GIA cũ thì tự động điều chỉnh SO_LUONG tương ứng.',
      },
      {
        stt: 13,
        field: 'DON_GIA_BH',
        dataType: 'Số',
        maxLength: '10',
        description: 'Đơn giá thanh toán bảo hiểm y tế ghi theo hướng dẫn tại Quyết định số 3176/QĐ-BYT',
        required: 'REQUIRED',
        isUniqueKey: true,
        extraNote:
          'Ghi đơn giá của thuốc, là giá theo hóa đơn mua vào; làm tròn đến 3 chữ số thập phân. Sử dụng dấu chấm "." để phân cách số thập phân.\n' +
          '- Thuốc tự bào chế: do Thủ trưởng phê duyệt thống nhất cơ quan BHXH.\n' +
          '- Đơn vị tính chia nhỏ: đơn giá chia nhỏ tương ứng.',
      },
      {
        stt: 14,
        field: 'QUY_CACH',
        dataType: 'Chuỗi',
        maxLength: '1024',
        description: 'Quy cách đóng gói; chỉ ghi đối với thuốc',
        required: 'Không bắt buộc với LOAI_THUOC = 9 hoặc 10',
      },
      {
        stt: 15,
        field: 'NHA_SX',
        dataType: 'Chuỗi',
        maxLength: '1024',
        description: 'Nhà sản xuất',
        required: 'REQUIRED',
      },
      {
        stt: 16,
        field: 'NUOC_SX',
        dataType: 'Chuỗi',
        maxLength: '100',
        description: 'Nước sản xuất',
        required: 'REQUIRED',
      },
      {
        stt: 17,
        field: 'NHA_THAU',
        dataType: 'Chuỗi',
        maxLength: '1024',
        description: 'Tên nhà thầu hoặc tên đơn vị cung ứng',
        required: 'Không bắt buộc với LOAI_THUOC = 5 hoặc 6 hoặc 8 hoặc LOAI_THAU = 3 hoặc 4 hoặc 5',
      },
      {
        stt: 18,
        field: 'TT_THAU',
        dataType: 'Chuỗi',
        maxLength: '50',
        description: 'Thông tin thầu ghi theo hướng dẫn tại Quyết định số 3176/QĐ-BYT; chỉ ghi đối với thuốc.',
        required: 'Không bắt buộc với LOAI_THUOC = 9 hoặc 10',
        isUniqueKey: true,
        extraNote:
          'Định dạng: Số QĐ;Mã gói thầu;Mã nhóm thầu;Năm ban hành.\n' +
          '- Có 2 nhà thầu trúng thầu: bổ sung mã gói thầu và thứ tự (Gi.YY).\n' +
          '- Áp thầu: bổ sung mã đơn vị ban hành.\n' +
          '- Tự bào chế: Số QĐ;Năm.\n' +
          '- Điều chuyển: theo cơ sở chuyển thuốc.',
      },
      {
        stt: 19,
        field: 'TU_NGAY_HD',
        dataType: 'Chuỗi',
        maxLength: '8',
        description: 'Thời điểm có hiệu lực hợp đồng cung ứng, ghi theo định dạng 8 ký tự (4 ký tự năm + 2 ký tự tháng + 2 ký tự ngày).',
        required: 'OPTIONAL',
      },
      {
        stt: 20,
        field: 'DEN_NGAY_HD',
        dataType: 'Chuỗi',
        maxLength: '8',
        description: 'Thời điểm hết hiệu lực của hợp đồng cung ứng, ghi theo định dạng 8 ký tự (4 ký tự năm + 2 ký tự tháng + 2 ký tự ngày).',
        required: 'OPTIONAL',
      },
      {
        stt: 21,
        field: 'MA_CSKCB',
        dataType: 'Chuỗi',
        maxLength: '5',
        description: 'Mã cơ sở khám bệnh, chữa bệnh',
        required: 'REQUIRED',
        isUniqueKey: true,
      },
      {
        stt: 22,
        field: 'LOAI_THUOC',
        dataType: 'Số',
        maxLength: '2',
        description:
          'Cách ghi loại thuốc "1": tân dược; "2": chế phẩm; "3": vị thuốc; "4": phóng xạ; "5": tân dược tự bào chế; "6": chế phẩm tự bào chế; "7": dược liệu; "8": vị thuốc tự bào chế, "9": máu, "10": chế phẩm máu',
        required: 'REQUIRED',
      },
      {
        stt: 23,
        field: 'LOAI_THAU',
        dataType: 'Số',
        maxLength: '1',
        description:
          'Cách ghi loại thầu "1": thầu tập trung; "2": thầu riêng tại cơ sở khám bệnh, chữa bệnh; "3": tự pha chế, bào chế, chế biến; "4": mua sắm theo Điều 49 Nghị định số 188/2025/NĐ-CP; "5": mua sắm theo khoản 4 Điều 80 Nghị định số 214/2025/NĐ-CP; "6": tùy chọn mua thêm; "7": nhận điều chuyển, điều tiết thuốc',
        required: 'REQUIRED',
        isUniqueKey: true,
      },
      {
        stt: 24,
        field: 'HT_THAU',
        dataType: 'Số',
        maxLength: '1',
        description:
          '- Cách ghi hình thức thầu "1": đấu thầu rộng rãi; "2": đấu thầu hạn chế; "3": chỉ định thầu; "4": chào hàng cạnh tranh; "5": mua sắm trực tiếp; "6": lựa chọn nhà thầu trong trường hợp đặc biệt; "7": đàm phán giá; "8": chào giá trực tuyến; "9": mua sắm trực tuyến).\n' +
          '- Không ghi chỉ tiêu này nếu LOAI_THAU = 3 hoặc 4 hoặc 5 hoặc 7.',
        required: 'OPTIONAL',
      },
      {
        stt: 25,
        field: 'MA_DVKT',
        dataType: 'Chuỗi',
        maxLength: '1024',
        description:
          'Mã dịch vụ kỹ thuật có sử dụng thuốc phóng xạ, chất đánh dấu.\n' +
          'Ghi 07 ký tự đầu của mã dịch vụ kỹ thuật theo danh mục dùng chung do Bộ Y tế ban hành.\n' +
          'Trường hợp thực hiện nhiều dịch vụ kỹ thuật ghi các mã cách nhau bằng dấu chấm phẩy ";"',
        required: 'OPTIONAL',
      },
      {
        stt: 26,
        field: 'TCCL',
        dataType: 'Chuỗi',
        maxLength: '50',
        description: 'Tiêu chuẩn chất lượng hoặc số công bố tiêu chuẩn chất lượng đối với dược liệu theo quy định của Bộ Y tế',
        required: 'OPTIONAL',
      },
      {
        stt: 27,
        field: 'BO_PHAN_VT',
        dataType: 'Số',
        maxLength: '1',
        description: 'Cách ghi bộ phận sử dụng của vị thuốc, dược liệu "1": rễ; "2": thân rễ; "3": quả; "4": hạt; "5": vỏ; "6": khác',
        required: 'OPTIONAL',
      },
      {
        stt: 28,
        field: 'TEN_KHOA_HOC',
        dataType: 'Chuỗi',
        maxLength: '500',
        description: 'Tên khoa học của vị thuốc, dược liệu',
        required: 'OPTIONAL',
      },
      {
        stt: 29,
        field: 'NGUON_GOC',
        dataType: 'Chuỗi',
        maxLength: '500',
        description: 'Nguồn gốc của vị thuốc, dược liệu',
        required: 'OPTIONAL',
      },
      {
        stt: 30,
        field: 'PP_CHEBIEN',
        dataType: 'Chuỗi',
        maxLength: '1024',
        description:
          'Mã phương pháp chế biến vị thuốc cổ truyền theo danh mục dùng chung do Bộ Y tế ban hành.\n' +
          'Trường hợp thực hiện nhiều phương pháp chế biến ghi các mã cách nhau bằng dấu chấm phẩy ";".',
        required: 'OPTIONAL',
        extraNote: 'Mã phương pháp chế biến ghi theo Phụ lục 3 Quyết định số 824/QĐ-BYT',
      },
      {
        stt: 31,
        field: 'MA_DL_NHAP',
        dataType: 'Chuỗi',
        maxLength: '3',
        description:
          'Tình trạng vị thuốc, dược liệu khi mua sắm theo Danh mục mã phương pháp chế biến vị thuốc y học cổ truyền do Bộ Y tế ban hành.',
        required: 'OPTIONAL',
        extraNote: 'Tình trạng vị thuốc, dược liệu khi mua sắm ghi theo Mã phương pháp chế biến ghi theo Phụ lục 3 Quyết định số 824/QĐ-BYT',
      },
      {
        stt: 32,
        field: 'MA_DL_CB',
        dataType: 'Chuỗi',
        maxLength: '3',
        description:
          'Tình trạng dược liệu được cơ sở khám bệnh, chữa bệnh trực tiếp chế biến theo Danh mục mã phương pháp chế biến vị thuốc y học cổ truyền do Bộ Y tế ban hành.\n' +
          'Trường hợp cơ sở khám bệnh, chữa bệnh không chế biến vị thuốc: không ghi chỉ tiêu này.',
        required: 'OPTIONAL',
        extraNote: 'Tình trạng dược liệu được cơ sở KCB trực tiếp chế biến ghi theo Phụ lục 3 Quyết định số 824/QĐ-BYT',
      },
      {
        stt: 33,
        field: 'TLHH_CB',
        dataType: 'Số',
        maxLength: '4',
        description: 'Tỷ lệ hao hút trong chế biến đối với vị thuốc, dược liệu',
        required: 'OPTIONAL',
      },
      {
        stt: 34,
        field: 'TLHH_BQ',
        dataType: 'Số',
        maxLength: '4',
        description: 'Tỷ lệ hao hút do bảo quản, cân chia đối với vị thuốc, dược liệu',
        required: 'OPTIONAL',
      },
      {
        stt: 35,
        field: 'MA_CSKCB_THUOC',
        dataType: 'Chuỗi',
        maxLength: '5',
        description: 'Trường hợp nhận thuốc chuyển, điều tiết từ cơ sở khám bệnh, chữa bệnh khác thì ghi C.XXXXX (XXXXX là mã cơ sở khám bệnh, chữa bệnh nơi chuyển thuốc đi)',
        required: 'OPTIONAL',
        isUniqueKey: true,
      },
      {
        stt: 36,
        field: 'TU_NGAY',
        dataType: 'Chuỗi',
        maxLength: '8',
        description:
          'Định dạng gồm 8 ký tự (4 ký tự năm + 2 ký tự tháng + 2 ký tự ngày).\n' +
          '- Trường hợp tạo lập danh mục sau khi ký hợp đồng lần đầu: ghi ngày hợp đồng có hiệu lực nhưng không sớm hơn thời điểm có hiệu lực của hợp đồng mua sắm hoặc thời điểm mua sắm.\n' +
          '- Trường hợp cập nhật, điều chỉnh: ghi thời điểm gửi văn bản thông báo đến cơ quan bảo hiểm xã hội.\n' +
          '- Mua sắm thuốc cấp cứu: ghi ngày trên hóa đơn của cơ sở KCB.',
        required: 'REQUIRED',
        isUniqueKey: true,
        extraNote: 'Lưu ý quy tắc: TU_NGAY là trường bắt buộc đưa vào KEY do 1 cơ sở KCB áp thầu cùng 1 QĐ có thể áp nhiều lần với số lượng khác nhau.',
      },
      {
        stt: 37,
        field: 'DEN_NGAY',
        dataType: 'Chuỗi',
        maxLength: '8',
        description:
          'Chỉ ghi khi cập nhật, điều chỉnh thông tin hoặc ngừng sử dụng: ghi thời điểm ngừng áp dụng, định dạng gồm 8 ký tự (4 ký tự năm + 2 ký tự tháng + 2 ký tự ngày).',
        required: 'OPTIONAL',
        extraNote:
          '- Trường hợp có thay đổi: gửi bảng cập nhật 02 dòng dữ liệu.\n' +
          '- Ngừng hiệu lực: KCB cập nhật DEN_NGAY của danh mục => đồng bộ trạng thái sang PM Giám định.\n' +
          '- Cập nhật danh mục với LOAI_THAU = 7 tự động giảm số lượng.\n' +
          '- Thay đổi DON_GIA tự động giảm số lượng thuốc tại DON_GIA cũ.\n' +
          '- Cập nhật LOAI_THAU = 6, số lượng cập nhật < 30% số lượng trúng thầu.',
      },
    ],
  },
  {
    id: 'BANG_4',
    group: 'DM_TT12',
    sidebarLabel: 'Mẫu số 04/DM',
    shortSubtitle: 'Bảng 4 — TBYT / VTYT',
    title: 'Mẫu số 04/DM (Bảng 4): Danh mục thiết bị y tế (vật tư y tế)',
    fileName: 'FileMau_Bang4.xlsx',
    fields: [
      {
        stt: 1,
        field: 'STT',
        dataType: 'Số',
        maxLength: '10',
        description: 'Số thứ tự',
        required: 'OPTIONAL',
      },
      {
        stt: 2,
        field: 'MA_VAT_TU',
        dataType: 'Chuỗi',
        maxLength: '50',
        description: 'Mã theo danh mục dùng chung do Bộ Y tế ban hành đối với thiết bị y tế ban hành kèm theo các Thông tư số 04/2017/TT-BYT và 24/2025/TT-BYT',
        required: 'REQUIRED',
        isUniqueKey: true,
      },
      {
        stt: 3,
        field: 'NHOM_VAT_TU',
        dataType: 'Chuỗi',
        maxLength: '1024',
        description: 'Tên nhóm thiết bị y tế theo quy định tại Thông tư số 04/2017/TT-BYT và Thông tư số 24/2025/TT-BYT',
        required: 'REQUIRED',
      },
      {
        stt: 4,
        field: 'TEN_VAT_TU',
        dataType: 'Chuỗi',
        maxLength: 'n',
        description: 'Tên thương mại ghi theo quyết định trúng thầu hoặc hình thức mua sắm khác',
        required: 'REQUIRED',
      },
      {
        stt: 5,
        field: 'MA_HIEU',
        dataType: 'Chuỗi',
        maxLength: 'n',
        description: 'Mã hiệu ghi theo hướng dẫn tại Quyết định 3176/QĐ-BYT',
        required: 'REQUIRED',
        isUniqueKey: true,
        extraNote:
          '- Ghi mã hiệu sản phẩm của TBYT, do Công ty sản xuất tự đặt. Có thể là Model/Serial/EMEI.\n' +
          '- Trường hợp có nhiều mã hiệu: ghi các mã cách nhau bằng dấu chấm phẩy ";".',
      },
      {
        stt: 6,
        field: 'SO_LUU_HANH',
        dataType: 'Chuỗi',
        maxLength: '20',
        description: 'Số lưu hành của thiết bị y tế theo quy định tại Nghị định số 07/2023/NĐ-CP',
        required: 'REQUIRED',
        isUniqueKey: true,
      },
      {
        stt: 7,
        field: 'TINHNANG_KT',
        dataType: 'Chuỗi',
        maxLength: 'n',
        description: 'Cấu hình, tính năng kỹ thuật cơ bản của thiết bị y tế (ví dụ: kích thước, cấu tạo, vật liệu...)',
        required: 'REQUIRED',
        extraNote: 'Ghi theo quyết định trúng thầu hoặc hình thức mua sắm khác',
      },
      {
        stt: 8,
        field: 'QUY_CACH',
        dataType: 'Chuỗi',
        maxLength: '1024',
        description: 'Quy cách đóng gói',
        required: 'REQUIRED',
      },
      {
        stt: 9,
        field: 'HANG_SX',
        dataType: 'Chuỗi',
        maxLength: '1024',
        description: 'Tên hãng sản xuất',
        required: 'Không bắt buộc với LOAI_THAU = 3',
      },
      {
        stt: 10,
        field: 'NUOC_SX',
        dataType: 'Chuỗi',
        maxLength: '100',
        description: 'Tên nước sản xuất',
        required: 'Không bắt buộc với LOAI_THAU = 3',
      },
      {
        stt: 11,
        field: 'DON_VI_TINH',
        dataType: 'Chuỗi',
        maxLength: '50',
        description: 'Đơn vị tính',
        required: 'REQUIRED',
      },
      {
        stt: 12,
        field: 'DON_GIA',
        dataType: 'Số',
        maxLength: '10',
        description:
          '- Đơn giá ghi theo kết quả trúng thầu hoặc hình thức mua sắm khác, tương ứng với đơn vị tính.\n' +
          '- Trường hợp thiết bị y tế do cơ sở khám bệnh, chữa bệnh tự sản xuất: là giá do cơ sở khám bệnh, chữa bệnh xây dựng và phê duyệt.',
        required: 'REQUIRED',
        isUniqueKey: true,
        extraNote:
          'Trường hợp thay đổi DON_GIA, cơ sở KCB cập nhật dòng dữ liệu mới trong đó chỉ tiêu SO_LUONG ghi số lượng áp dụng theo DON_GIA mới, dòng dữ liệu với DON_GIA cũ sẽ tự động điều chỉnh SO_LUONG tương ứng.',
      },
      {
        stt: 13,
        field: 'DON_GIA_BH',
        dataType: 'Số',
        maxLength: '10',
        description: 'Đơn giá thanh toán bảo hiểm y tế theo hướng dẫn tại Quyết định số 3176/QĐ-BYT',
        required: 'REQUIRED',
        isUniqueKey: true,
        extraNote:
          '- Ghi đơn giá làm tròn đến 3 (ba) chữ số thập phân.\n' +
          '- Đối với TBYT: Ghi đơn giá đấu thầu hoặc giá thanh toán tại cơ sở tư nhân.\n' +
          '- Nếu TBYT quy định mức thanh toán BHYT thấp hơn giá mua vào: DON_GIA_BH = Mức thanh toán BHYT.\n' +
          '- TBYT tái sử dụng: là giá thanh toán của 1 lần tái sử dụng.',
      },
      {
        stt: 14,
        field: 'TYLE_TT_BH',
        dataType: 'Số',
        maxLength: '3',
        description:
          'Tỷ lệ thanh toán bảo hiểm y tế đối với thiết bị y tế có quy định tỷ lệ (%), biểu thị bằng số nguyên dương. Ví dụ: tỷ lệ thanh toán của thiết bị y tế là 50% thì ghi là 50, thiết bị y tế không quy định tỷ lệ thanh toán thì ghi 100.',
        required: 'REQUIRED',
      },
      {
        stt: 15,
        field: 'SO_LUONG',
        dataType: 'Số',
        maxLength: '10',
        description: 'Số lượng theo kết quả trúng thầu hoặc hình thức mua sắm khác',
        required: 'REQUIRED',
        extraNote:
          '- Ghi số lượng tương ứng với các hình thức mua sắm\n' +
          '- Trường hợp điều chuyển TBYT: ghi số lượng điều chuyển',
      },
      {
        stt: 16,
        field: 'DINH_MUC',
        dataType: 'Số',
        maxLength: '4',
        description:
          'Số lần sử dụng của thiết bị y tế tái sử dụng (nếu có). Ví dụ: Băng đạn dùng cho dụng cụ khâu cắt nội soi đa năng sử dụng 04 lần thì ghi là "4".',
        required: 'OPTIONAL',
      },
      {
        stt: 17,
        field: 'NHA_THAU',
        dataType: 'Chuỗi',
        maxLength: '1024',
        description: 'Tên nhà thầu hoặc tên đơn vị cung ứng',
        required: 'Không bắt buộc với LOAI_THAU = 3',
      },
      {
        stt: 18,
        field: 'TT_THAU',
        dataType: 'Chuỗi',
        maxLength: '50',
        description: 'Thông tin thầu ghi theo hướng dẫn tại Quyết định 3176/QĐ-BYT',
        required: 'REQUIRED',
        isUniqueKey: true,
      },
      {
        stt: 19,
        field: 'TU_NGAY_HD',
        dataType: 'Chuỗi',
        maxLength: '8',
        description: 'Thời điểm có hiệu lực hợp đồng cung ứng, ghi theo định dạng 8 ký tự (4 ký tự năm + 2 ký tự tháng + 2 ký tự ngày)',
        required: 'Không bắt buộc đối với LOAI_THAU = 3 hoặc 4 hoặc 5 hoặc 7',
      },
      {
        stt: 20,
        field: 'DEN_NGAY_HD',
        dataType: 'Chuỗi',
        maxLength: '8',
        description: 'Thời điểm hết hiệu lực của hợp đồng cung ứng, ghi theo định dạng 8 ký tự (4 ký tự năm + 2 ký tự tháng + 2 ký tự ngày)',
        required: 'Không bắt buộc đối với LOAI_THAU = 3 hoặc 4 hoặc 5 hoặc 7',
      },
      {
        stt: 21,
        field: 'MA_CSKCB',
        dataType: 'Chuỗi',
        maxLength: '5',
        description: 'Mã cơ sở khám bệnh, chữa bệnh',
        required: 'REQUIRED',
        isUniqueKey: true,
      },
      {
        stt: 22,
        field: 'LOAI_THAU',
        dataType: 'Số',
        maxLength: '2',
        description:
          'Cách ghi loại thầu "1": thầu tập trung;\n' +
          '"2": thầu riêng tại cơ sở khám bệnh, chữa bệnh; "3": tự sản xuất;\n' +
          '"4": mua sắm theo Điều 49 Nghị định số 188/2025/NĐ-CP;\n' +
          '"5": mua sắm theo khoản 4 Điều 80 Nghị định số 214/2025/NĐ-CP; "6": tùy chọn mua thêm;\n' +
          '"7": nhận điều chuyển thiết bị y tế',
        required: 'REQUIRED',
        isUniqueKey: true,
      },
      {
        stt: 23,
        field: 'HT_THAU',
        dataType: 'Số',
        maxLength: '2',
        description:
          '- Cách ghi hình thức đấu thầu "1": đấu thầu rộng rãi; "2": đấu thầu hạn chế; "3": chỉ định thầu; "4": chào hàng cạnh tranh; "5": mua sắm trực tiếp; "6": lựa chọn nhà thầu trong trường hợp đặc biệt; "7": đàm phán giá; "8": chào giá trực tuyến; "9": mua sắm trực tuyến).\n' +
          '- Trường hợp LOAI_THAU = 3 hoặc 4 hoặc 5 hoặc 7: không ghi chỉ tiêu này.',
        required: 'Không bắt buộc đối với LOAI_THAU = 3 hoặc 4 hoặc 5 hoặc 7',
      },
      {
        stt: 24,
        field: 'MA_CSKCB_TBYT',
        dataType: 'Chuỗi',
        maxLength: '5',
        description:
          'Trường hợp nhận thiết bị y tế thuộc phạm vi thanh toán bảo hiểm y tế điều chuyển từ cơ sở khám bệnh, chữa bệnh khác theo quy định để điều trị cho người bệnh thì ghi C.XXXXX (XXXXX là mã cơ sở khám bệnh, chữa bệnh nơi chuyển thiết bị y tế đi)',
        required: 'Chỉ bắt buộc với LOAI_THAU = 7',
        isUniqueKey: true,
      },
      {
        stt: 25,
        field: 'TU_NGAY',
        dataType: 'Chuỗi',
        maxLength: '8',
        description:
          'Định dạng gồm 8 ký tự (4 ký tự năm + 2 ký tự tháng + 2 ký tự ngày).\n' +
          '- Trường hợp tạo lập danh mục sau khi ký hợp đồng lần đầu: ghi ngày hợp đồng có hiệu lực.\n' +
          '- Trường hợp cập nhật, điều chỉnh: ghi thời điểm gửi văn bản thông báo đến CQ BHXH.\n' +
          '- Trường hợp cấp cứu: ghi ngày trên hóa đơn.',
        required: 'REQUIRED',
        isUniqueKey: true,
        extraNote: 'Lưu ý quy tắc: TU_NGAY là trường bắt buộc đưa vào KEY do 1 cơ sở KCB áp thầu cùng 1 QĐ có thể áp nhiều lần với số lượng khác nhau.',
      },
      {
        stt: 26,
        field: 'DEN_NGAY',
        dataType: 'Chuỗi',
        maxLength: '8',
        description:
          'Chỉ ghi khi cập nhật, điều chỉnh thông tin hoặc ngừng sử dụng: ghi thời điểm ngừng áp dụng, định dạng gồm 8 ký tự (4 ký tự năm + 2 ký tự tháng + 2 ký tự ngày).',
        required: 'OPTIONAL',
        extraNote:
          '- Có thay đổi thông tin: gửi bảng cập nhật 02 dòng dữ liệu.\n' +
          '- Ngừng hiệu lực: cập nhật DEN_NGAY đồng bộ trạng thái sang PM Giám định.\n' +
          '- Cập nhật LOAI_THAU = 7 tự động giảm số lượng tại nơi điều chuyển.\n' +
          '- Thay đổi DON_GIA, DON_GIA_BH tự động giảm số lượng tại giá cũ (KEY: MA_VAT_TU, TEN_VAT_TU, MA_HIEU, SO_LUU_HANH, LOAI_THAU).',
      },
    ],
  },
  {
    id: 'BANG_5',
    group: 'DM_TT12',
    sidebarLabel: 'Mẫu số 05/DM',
    shortSubtitle: 'Bảng 5 — Dịch vụ KCB (DVKT)',
    title: 'Mẫu số 05/DM (Bảng 5): Danh mục dịch vụ khám bệnh, chữa bệnh',
    fileName: 'FileMau_Bang5.xlsx',
    fields: [
      {
        stt: 1,
        field: 'STT',
        dataType: 'Số',
        maxLength: '6',
        description: 'Số thứ tự',
        required: 'REQUIRED',
      },
      {
        stt: 2,
        field: 'MA_DICH_VU',
        dataType: 'Chuỗi',
        maxLength: '20',
        description: 'Mã dịch vụ khám bệnh, chữa bệnh ghi theo hướng dẫn tại Quyết định số 3176/QĐ-BYT của Bộ Y tế',
        required: 'REQUIRED',
        isUniqueKey: true,
        extraNote:
          'Ghi mã dịch vụ kỹ thuật hoặc mã tiền khám hoặc mã tiền giường bệnh.\n' +
          '- Chuyển mẫu bệnh phẩm/người bệnh đến cơ sở khác: XX.YYYY.ZZZZ.K.WWWWW (WWWWW là mã cơ sở nhận).\n' +
          '- DVKT sử dụng phương pháp vô cảm gây tê: bổ sung ký hiệu "_GT".',
      },
      {
        stt: 3,
        field: 'TEN_DICH_VU',
        dataType: 'Chuỗi',
        maxLength: 'n',
        description: 'Tên dịch vụ kỹ thuật được cấp có thẩm quyền phê duyệt thực hiện hoặc tên giường bệnh, khám bệnh theo danh mục dùng chung do Bộ Y tế ban hành.',
        required: 'REQUIRED',
        isUniqueKey: true,
      },
      {
        stt: 4,
        field: 'TEN_DVKT_GIA',
        dataType: 'Chuỗi',
        maxLength: 'n',
        description:
          'Tên dịch vụ phê duyệt giá tại quyết định/nghị quyết của cấp có thẩm quyền hoặc tên giường bệnh theo khoa, khám bệnh. Lưu ý:\n' +
          '- DVKT cần ghi rõ vị trí, phương pháp: mô tả chi tiết trong ngoặc vuông [ ].\n' +
          '- DVKT sử dụng gây tê: bổ sung cụm từ "[gây tê]" sau tên dịch vụ.',
        required: 'REQUIRED',
        isUniqueKey: true,
      },
      {
        stt: 5,
        field: 'DON_GIA',
        dataType: 'Số',
        maxLength: '15',
        description: 'Đơn giá dịch vụ khám bệnh, chữa bệnh thanh toán bảo hiểm y tế chưa bao gồm chi phí của thuốc phóng xạ và chất đánh dấu.',
        required: 'REQUIRED',
      },
      {
        stt: 6,
        field: 'QUY_TRINH',
        dataType: 'Chuỗi',
        maxLength: '50',
        description:
          'Ngày và số, ký hiệu của quyết định ban hành Quy trình chuyên môn kỹ thuật của người đứng đầu cơ sở khám bệnh, chữa bệnh, trường hợp cơ sở không ban hành thì ghi theo quyết định của Bộ Y tế. Định dạng YYYYMMDD_Z.',
        required: 'REQUIRED',
      },
      {
        stt: 7,
        field: 'SO_LUONG_CGKT',
        dataType: 'Số',
        maxLength: '4',
        description: 'Số lượng dịch vụ thực hiện theo hợp đồng chuyển giao kỹ thuật',
        required: 'Chỉ ghi đối với dịch vụ thực hiện theo hợp đồng chuyển giao kỹ thuật',
      },
      {
        stt: 8,
        field: 'CSKCB_CGKT',
        dataType: 'Chuỗi',
        maxLength: '5',
        description: 'Mã cơ sở khám bệnh, chữa bệnh chuyển giao dịch vụ kỹ thuật (nếu có)',
        required: 'Chỉ ghi đối với cơ sở khám bệnh, chữa bệnh nhận chuyển giao dịch vụ kỹ thuật từ cơ sở khác',
      },
      {
        stt: 9,
        field: 'CSKCB_CLS',
        dataType: 'Chuỗi',
        maxLength: '5',
        description: 'Mã cơ sở khám bệnh, chữa bệnh thực hiện dịch vụ cận lâm sàng (nếu có)',
        required: 'Chỉ ghi đối với cơ sở khám bệnh, chữa bệnh chuyển dịch vụ cận lâm sàng',
      },
      {
        stt: 10,
        field: 'QD_DVKT',
        dataType: 'Chuỗi',
        maxLength: '50',
        description: 'Ngày và số, ký hiệu của quyết định phê duyệt danh mục kỹ thuật trong KCB, định dạng YYYYMMDD_Z',
        required: 'REQUIRED',
      },
      {
        stt: 11,
        field: 'QD_PD_GIA',
        dataType: 'Chuỗi',
        maxLength: '50',
        description:
          '- Ngày và số, ký hiệu của quyết định phê duyệt giá thực hiện tại cơ sở.\n' +
          '- CS tư nhân áp giá CS công lập: ngày ban hành_số ký hiệu_mã cơ sở công lập.\n' +
          '- Dịch vụ CLS chuyển đi: ghi số văn bản phê duyệt giá tại nơi thực hiện.\n' +
          '- Hợp đồng chuyển giao: ghi số văn bản phê duyệt giá của cơ sở chuyển giao.',
        required: 'REQUIRED',
        isUniqueKey: true,
      },
      {
        stt: 12,
        field: 'GHI_CHU',
        dataType: 'Chuỗi',
        maxLength: 'n',
        description: 'Ghi theo văn bản phê duyệt giá',
        required: 'OPTIONAL',
        extraNote: 'Ghi theo cột ghi chú tại bảng giá dịch vụ kỹ thuật và xét nghiệm',
      },
      {
        stt: 13,
        field: 'THUOCPX_MA_THUOC',
        dataType: 'Chuỗi',
        maxLength: '15',
        description: 'Mã thuốc phóng xạ hoặc chất đánh dấu theo danh mục dùng chung do Bộ Y tế ban hành',
        required: 'OPTIONAL',
        isUniqueKey: true,
        extraNote: 'Trường hợp dịch vụ kỹ thuật có sử dụng thuốc phóng xạ, chất đánh dấu thì ghi thông tin thuốc tương ứng.',
      },
      {
        stt: 14,
        field: 'THUOCPX_TEN_THUOC',
        dataType: 'Chuỗi',
        maxLength: '1024',
        description: 'Tên phóng xạ hoặc chất đánh dấu',
        required: 'OPTIONAL',
      },
      {
        stt: 15,
        field: 'THUOCPX_SO_DANG_KY',
        dataType: 'Chuỗi',
        maxLength: '50',
        description: 'Số đăng ký của thuốc phóng xạ hoặc chất đánh dấu',
        required: 'OPTIONAL',
        isUniqueKey: true,
      },
      {
        stt: 16,
        field: 'THUOCPX_DON_VI_TINH',
        dataType: 'Chuỗi',
        maxLength: '1024',
        description: 'Đơn vị tính của thuốc phóng xạ hoặc chất đánh dấu',
        required: 'OPTIONAL',
      },
      {
        stt: 17,
        field: 'THUOCPX_TT_THAU',
        dataType: 'Chuỗi',
        maxLength: '1024',
        description: 'Thông tin thầu của thuốc phóng xạ hoặc chất đánh dấu theo hướng dẫn tại Quyết định số 3176/QĐ-BYT',
        required: 'OPTIONAL',
        isUniqueKey: true,
        extraNote:
          'Ghi thông tin thầu của thuốc theo thứ tự: Số QĐ; mã gói thầu; mã nhóm thầu; năm.\n' +
          '- Hai nhà thầu trúng: bổ sung Gi.YY.\n' +
          '- Áp thầu: bổ sung mã đơn vị ban hành.\n' +
          '- Thuốc tự bào chế: Số quyết định;XXXX (Năm).\n' +
          '- Chuyển thuốc/DVKT chuyển đi: ghi thông tin thầu tại cơ sở nơi thực hiện.',
      },
      {
        stt: 18,
        field: 'THUOCPX_DON_GIA_THUOC',
        dataType: 'Số',
        maxLength: '15',
        description: 'Đơn giá của thuốc phóng xạ hoặc chất đánh dấu',
        required: 'OPTIONAL',
      },
      {
        stt: 19,
        field: 'THUOCPX_DM_NSX_CDD',
        dataType: 'Số',
        maxLength: '15',
        description: 'Định mức sử dụng chất đánh dấu của nhà sản xuất đối với từng dịch vụ kỹ thuật',
        required: 'OPTIONAL',
      },
      {
        stt: 20,
        field: 'THUOCPX_DM_THUCTE_CDD',
        dataType: 'Số',
        maxLength: '15',
        description: 'Định mức sử dụng thực tế bình quân của chất đánh dấu theo quy định của Bộ Y tế',
        required: 'OPTIONAL',
      },
      {
        stt: 21,
        field: 'THUOCPX_LIEU_BQ_PX',
        dataType: 'Số',
        maxLength: '8',
        description: 'Liều sử dụng bình quân của thuốc phóng xạ sử dụng trong dịch vụ kỹ thuật.',
        required: 'OPTIONAL',
      },
      {
        stt: 22,
        field: 'THUOCPX_TL_THUCTE_BQ_PX',
        dataType: 'Số',
        maxLength: '15',
        description: 'Tỷ lệ sử dụng thực tế bình quân của thuốc phóng xạ',
        required: 'OPTIONAL',
      },
      {
        stt: 23,
        field: 'THUOCPX_THANH_TIEN_THUOC',
        dataType: 'Số',
        maxLength: '15',
        description:
          '- Thành tiền chi phí thuốc phóng xạ, được tính bằng DON_GIA_THUOC của thuốc phóng xạ nhân với LIEU_BQ_PX chia cho TL_THUCTE_BQ_PX.\n' +
          '- Thành tiền chi phí chất đánh dấu, được tính bằng DON_GIA_THUOC của chất đánh dấu nhân với DM_THUCTE_CDD.',
        required: 'OPTIONAL',
      },
      {
        stt: 24,
        field: 'GIA_THANH_TOAN',
        dataType: 'Số',
        maxLength: '15',
        description:
          '- Giá thanh toán bảo hiểm y tế bằng DON_GIA đối với dịch vụ khám bệnh, chữa bệnh không sử dụng thuốc phóng xạ, chất đánh dấu.\n' +
          '- Giá thanh toán bảo hiểm y tế bằng DON_GIA cộng với THANH_TIEN_THUOC của thuốc phóng xạ, chất đánh dấu đối với dịch vụ kỹ thuật có sử dụng thuốc phóng xạ, chất đánh dấu.',
        required: 'REQUIRED',
      },
      {
        stt: 25,
        field: 'TU_NGAY',
        dataType: 'Chuỗi',
        maxLength: '8',
        description:
          '- Trường hợp tạo lập danh mục sau khi ký hợp đồng lần đầu: ghi ngày hợp đồng có hiệu lực.\n' +
          '- Trường hợp cập nhật, điều chỉnh trong quá trình thực hiện hợp đồng: ghi thời điểm gửi văn bản thông báo đến cơ quan bảo hiểm xã hội hoặc ngày cơ sở khám bệnh, chữa bệnh đề nghị trên văn bản thông báo nếu thời điểm đề nghị áp dụng sau ngày nhận được văn bản, định dạng gồm 8 ký tự (4 ký tự năm + 2 ký tự tháng + 2 ký tự ngày).',
        required: 'REQUIRED',
      },
      {
        stt: 26,
        field: 'DEN_NGAY',
        dataType: 'Chuỗi',
        maxLength: '8',
        description:
          'Chỉ ghi khi cập nhật, điều chỉnh thông tin hoặc ngừng sử dụng: ghi thời điểm ngừng áp dụng, định dạng gồm 8 ký tự (4 ký tự năm + 2 ký tự tháng + 2 ký tự ngày).',
        required: 'OPTIONAL',
        extraNote:
          'Trường hợp có thay đổi thông tin danh mục: cơ sở KCB gửi bảng cập nhật gồm 02 dòng dữ liệu, trong đó dòng thứ nhất ghi thông tin cũ và DEN_NGAY là ngày ngừng áp dụng, dòng thứ 2 ghi thông tin thay đổi và TU_NGAY là ngày bắt đầu áp dụng, để trống chỉ tiêu DEN_NGAY.\n' +
          '- Trường hợp ngừng hiệu lực: cơ sở KCB cập nhật DEN_NGAY của danh mục => đồng bộ trạng thái sang PM Giám định; cơ sở KCB không được hiệu chỉnh thông tin đối với danh mục đã hết hiệu lực.',
      },
      {
        stt: 27,
        field: 'MA_CSKCB',
        dataType: 'Chuỗi',
        maxLength: '5',
        description: 'Mã cơ sở khám bệnh, chữa bệnh',
        required: 'REQUIRED',
        isUniqueKey: true,
      },
    ],
  },
  {
    id: 'BANG_6',
    group: 'DM_TT12',
    sidebarLabel: 'Mẫu số 06/DM',
    shortSubtitle: 'Bảng 6 — TBYT thực hiện DV',
    title: 'Mẫu số 06/DM (Bảng 6): Danh mục thiết bị y tế thực hiện dịch vụ',
    fileName: 'FileMau_Bang6.xlsx',
    fields: [
      {
        stt: 1,
        field: 'STT',
        dataType: 'Số',
        maxLength: '10',
        description: 'Số thứ tự',
        required: 'REQUIRED',
      },
      {
        stt: 2,
        field: 'TEN_TB',
        dataType: 'Chuỗi',
        maxLength: 'n',
        description: 'Tên thiết bị y tế',
        required: 'REQUIRED',
      },
      {
        stt: 3,
        field: 'KY_HIEU',
        dataType: 'Chuỗi',
        maxLength: '1024',
        description: 'Model của thiết bị y tế',
        required: 'REQUIRED',
        isUniqueKey: true,
      },
      {
        stt: 4,
        field: 'CONGTY_SX',
        dataType: 'Chuỗi',
        maxLength: '1024',
        description: 'Tên công ty sản xuất',
        required: 'REQUIRED',
      },
      {
        stt: 5,
        field: 'NUOC_SX',
        dataType: 'Chuỗi',
        maxLength: '100',
        description: 'Tên nước sản xuất',
        required: 'REQUIRED',
      },
      {
        stt: 6,
        field: 'NAM_SX',
        dataType: 'Số',
        maxLength: '4',
        description: 'Năm sản xuất',
        required: 'REQUIRED',
      },
      {
        stt: 7,
        field: 'NAM_SD',
        dataType: 'Số',
        maxLength: '4',
        description: 'Năm bắt đầu đưa vào sử dụng',
        required: 'REQUIRED',
      },
      {
        stt: 8,
        field: 'MA_MAY',
        dataType: 'Chuỗi',
        maxLength: 'n',
        description: 'Mã máy thực hiện dịch vụ cận lâm sàng, phẫu thuật, thủ thuật, ghi theo hướng dẫn tại Quyết định số 3176/QĐ-BYT',
        required: 'REQUIRED',
        isUniqueKey: true,
        extraNote:
          'Ghi mã các máy theo nguyên tắc: XX.n.Z\n' +
          '- XX/XXX: Mã nhóm (HH, VS, SH, SA, XQ, CL, MRI, PT, TT...)\n' +
          '- n: Nguồn kinh phí (1: NSNN; 2: Tài trợ; 3: Khác). Nếu 3 ghi rõ trong [ ].\n' +
          '- Z: Số serial của máy. Nếu là hệ thống, ghi các serial cách nhau bằng dấu chấm phẩy ";".',
      },
      {
        stt: 9,
        field: 'SO_LUU_HANH',
        dataType: 'Chuỗi',
        maxLength: '20',
        description: 'Số lưu hành của thiết bị y tế theo quy định tại Nghị định số 07/2023/NĐ-CP',
        required: 'REQUIRED',
        isUniqueKey: true,
      },
      {
        stt: 10,
        field: 'HD_TU',
        dataType: 'Chuỗi',
        maxLength: '8',
        description:
          '- Chỉ ghi đối với thiết bị y tế có hợp đồng thuê, mua trả chậm, trả dần hoặc mượn.\n' +
          '- Thời điểm có hiệu lực trên hợp đồng, ghi theo định dạng 8 ký tự (4 ký tự năm + 2 ký tự tháng + 2 ký tự ngày).',
        required: 'Bắt buộc đối với thiết bị y tế có hợp đồng thuê, mua trả chậm, trả dần hoặc mượn',
      },
      {
        stt: 11,
        field: 'HD_DEN',
        dataType: 'Chuỗi',
        maxLength: '8',
        description:
          '- Chỉ ghi đối với thiết bị y tế có hợp đồng thuê, mua trả chậm, trả dần hoặc mượn.\n' +
          '- Thời điểm hết hiệu lực trên hợp đồng, ghi theo định dạng 8 ký tự (4 ký tự năm + 2 ký tự tháng + 2 ký tự ngày).',
        required: 'Bắt buộc đối với thiết bị y tế có hợp đồng thuê, mua trả chậm, trả dần hoặc mượn',
      },
      {
        stt: 12,
        field: 'TU_NGAY',
        dataType: 'Chuỗi',
        maxLength: '8',
        description:
          '- Trường hợp tạo lập danh mục sau khi ký hợp đồng lần đầu: ghi ngày hợp đồng có hiệu lực.\n' +
          '- Trường hợp cập nhật, điều chỉnh trong quá trình thực hiện hợp đồng:\n' +
          '+ Đối với thiết bị y tế phải kiểm định, thiết bị y tế bức xạ, chiếu xạ, thiết bị X-quang chẩn đoán: ghi thời điểm đề nghị thực hiện nằm trong thời gian máy đủ điều kiện sử dụng.\n' +
          '+ Đối với thiết bị y tế còn lại: ghi thời điểm gửi văn bản thông báo đến cơ quan bảo hiểm xã hội hoặc ngày cơ sở khám bệnh, chữa bệnh đề nghị trên văn bản thông báo nếu thời điểm đề nghị áp dụng sau ngày nhận được văn bản.',
        required: 'REQUIRED',
      },
      {
        stt: 13,
        field: 'DEN_NGAY',
        dataType: 'Chuỗi',
        maxLength: '8',
        description:
          '- Đối với thiết bị y tế phải kiểm định; thiết bị y tế bức xạ, chiếu xạ, thiết bị X-quang chẩn đoán: ghi thời điểm cuối cùng thiết bị y tế đủ điều kiện sử dụng.\n' +
          '- Đối với thiết bị y tế còn lại: chỉ ghi khi cập nhật, điều chỉnh thông tin hoặc ngừng sử dụng thì ghi thời điểm ngừng áp dụng.',
        required: 'Bắt buộc đối với thiết bị phải kiểm định; thiết bị bức xạ, chiếu xạ, thiết bị X-quang chẩn đoán',
        extraNote:
          'Trường hợp có thay đổi thông tin danh mục: cơ sở KCB gửi bảng cập nhật gồm 02 dòng dữ liệu, trong đó dòng thứ nhất ghi thông tin cũ và DEN_NGAY là ngày ngừng áp dụng, dòng thứ 2 ghi thông tin thay đổi và TU_NGAY là ngày bắt đầu áp dụng, để trống chỉ tiêu DEN_NGAY.\n' +
          '- Trường hợp ngừng hiệu lực: cơ sở KCB cập nhật DEN_NGAY của danh mục => đồng bộ trạng thái sang PM Giám định; cơ sở KCB không được hiệu chỉnh thông tin đối với danh mục đã hết hiệu lực.',
      },
      {
        stt: 14,
        field: 'MA_CSKCB',
        dataType: 'Chuỗi',
        maxLength: '5',
        description: 'Mã cơ sở khám bệnh, chữa bệnh',
        required: 'REQUIRED',
        isUniqueKey: true,
      },
    ],
  },
  {
    id: 'MAU_01BH',
    group: 'MAU_01BH',
    sidebarLabel: 'Mẫu 01/BH (C79)',
    shortSubtitle: 'Tổng hợp C79 — 20 cột',
    title: 'Mẫu số 01/BH (C79): Bảng tổng hợp đề nghị thanh toán KCB BHYT (20 cột)',
    fileName: 'BH_MAU_01_Template.xlsx',
    fields: [
      { stt: 1, field: 'STT', dataType: 'Số', maxLength: '10', description: 'Số thứ tự hồ sơ', required: 'REQUIRED' },
      { stt: 2, field: 'HO_TEN', dataType: 'Chuỗi', maxLength: '250', description: 'Họ và tên người bệnh', required: 'REQUIRED' },
      { stt: 3, field: 'NGAY_SINH', dataType: 'Chuỗi', maxLength: '12', description: 'Ngày sinh người bệnh (YYYYMMDDHHmm hoặc dd/MM/yyyy; phần mềm tự chuẩn hóa 12 ký tự)', required: 'REQUIRED' },
      { stt: 4, field: 'GIOI_TINH', dataType: 'Số', maxLength: '1', description: 'Giới tính (1: Nam; 2: Nữ; 3: Chưa xác định)', required: 'REQUIRED' },
      { stt: 5, field: 'MA_THE_BHYT', dataType: 'Chuỗi', maxLength: '15', description: 'Mã thẻ bảo hiểm y tế (15 ký tự)', required: 'REQUIRED', isUniqueKey: true },
      { stt: 6, field: 'MA_BENH_CHINH', dataType: 'Chuỗi', maxLength: '7', description: 'Mã bệnh chính theo phân loại ICD-10', required: 'REQUIRED' },
      { stt: 7, field: 'NGAY_VAO', dataType: 'Chuỗi', maxLength: '12', description: 'Ngày giờ vào viện (định dạng YYYYMMDDHHmm)', required: 'REQUIRED', isUniqueKey: true },
      { stt: 8, field: 'NGAY_VAO_NOI_TRU', dataType: 'Chuỗi', maxLength: '12', description: 'Ngày giờ vào điều trị nội trú (nếu có, định dạng YYYYMMDDHHmm)', required: 'OPTIONAL' },
      { stt: 9, field: 'NGAY_RA', dataType: 'Chuỗi', maxLength: '12', description: 'Ngày giờ ra viện (định dạng YYYYMMDDHHmm)', required: 'REQUIRED', isUniqueKey: true },
      { stt: 10, field: 'SO_NGAY_DTRI', dataType: 'Số', maxLength: '4', description: 'Số ngày điều trị thực tế (mặc định 0 nếu ngoại trú)', required: 'REQUIRED' },
      { stt: 11, field: 'MA_LOAI_KCB', dataType: 'Chuỗi', maxLength: '2', description: 'Mã loại khám chữa bệnh 2 chữ số (01: Khám bệnh; 02: ĐT ngoại trú; 03: ĐT nội trú; 04: ĐT ban ngày...)', required: 'REQUIRED' },
      { stt: 12, field: 'T_TONGCHI_BV', dataType: 'Số', maxLength: '15', description: 'Tổng chi phí khám chữa bệnh theo giá bệnh viện', required: 'REQUIRED' },
      { stt: 13, field: 'T_TONGCHI_BH', dataType: 'Số', maxLength: '15', description: 'Tổng chi phí KCB trong phạm vi BHYT (T_BHTT + T_BNCCT)', required: 'REQUIRED' },
      { stt: 14, field: 'T_BHTT', dataType: 'Số', maxLength: '15', description: 'Số tiền đề nghị quỹ BHYT thanh toán', required: 'REQUIRED' },
      { stt: 15, field: 'T_BNCCT', dataType: 'Số', maxLength: '15', description: 'Số tiền người bệnh cùng chi trả', required: 'REQUIRED' },
      { stt: 16, field: 'T_BNTT', dataType: 'Số', maxLength: '15', description: 'Số tiền người bệnh tự trả', required: 'REQUIRED' },
      { stt: 17, field: 'T_NGUONKHAC', dataType: 'Số', maxLength: '15', description: 'Chi phí từ nguồn viện trợ, tài trợ khác', required: 'OPTIONAL' },
      { stt: 18, field: 'MA_CSKCB', dataType: 'Chuỗi', maxLength: '5', description: 'Mã cơ sở khám bệnh, chữa bệnh (5 ký tự)', required: 'REQUIRED' },
      { stt: 19, field: 'NAM_QT', dataType: 'Số', maxLength: '4', description: 'Năm quyết toán (tự trích từ NGAY_RA nếu để trống)', required: 'REQUIRED' },
      { stt: 20, field: 'THANG_QT', dataType: 'Số', maxLength: '2', description: 'Tháng quyết toán 1..12 (tự trích từ NGAY_RA nếu để trống)', required: 'REQUIRED' },
    ],
  },
  {
    id: 'MAU_01BH_7980',
    group: 'MAU_01BH',
    sidebarLabel: 'Mẫu 01/BH (7980a)',
    shortSubtitle: 'Form 7980a — 42 cột',
    title: 'Mẫu số 01/BH (7980a): Bảng tổng hợp 42 cột xuất từ HIS',
    fileName: 'FileMau_7980a.xlsx',
    fields: [
      { stt: 1, field: 'STT', dataType: 'Số', maxLength: '10', description: 'Số thứ tự hồ sơ', required: 'REQUIRED' },
      { stt: 2, field: 'MA_BN', dataType: 'Chuỗi', maxLength: '50', description: 'Mã bệnh nhân', required: 'OPTIONAL' },
      { stt: 3, field: 'HO_TEN', dataType: 'Chuỗi', maxLength: '250', description: 'Họ và tên người bệnh', required: 'REQUIRED' },
      { stt: 4, field: 'NGAY_SINH', dataType: 'Chuỗi', maxLength: '12', description: 'Ngày sinh người bệnh', required: 'REQUIRED' },
      { stt: 5, field: 'GIOI_TINH', dataType: 'Số', maxLength: '1', description: 'Giới tính (1: Nam; 2: Nữ)', required: 'REQUIRED' },
      { stt: 6, field: 'DIA_CHI', dataType: 'Chuỗi', maxLength: '500', description: 'Địa chỉ cư trú', required: 'OPTIONAL' },
      { stt: 7, field: 'MA_THE', dataType: 'Chuỗi', maxLength: '15', description: 'Mã thẻ BHYT (tự ánh xạ sang MA_THE_BHYT)', required: 'REQUIRED', isUniqueKey: true },
      { stt: 8, field: 'MA_DKBD', dataType: 'Chuỗi', maxLength: '5', description: 'Mã nơi đăng ký KCB ban đầu', required: 'OPTIONAL' },
      { stt: 9, field: 'GT_THE_TU', dataType: 'Chuỗi', maxLength: '8', description: 'Giá trị thẻ từ ngày (YYYYMMDD)', required: 'OPTIONAL' },
      { stt: 10, field: 'GT_THE_DEN', dataType: 'Chuỗi', maxLength: '8', description: 'Giá trị thẻ đến ngày (YYYYMMDD)', required: 'OPTIONAL' },
      { stt: 11, field: 'MA_BENH', dataType: 'Chuỗi', maxLength: '7', description: 'Mã bệnh chính ICD-10 (tự ánh xạ sang MA_BENH_CHINH)', required: 'REQUIRED' },
      { stt: 12, field: 'MA_BENHKHAC', dataType: 'Chuỗi', maxLength: '100', description: 'Mã bệnh kèm theo', required: 'OPTIONAL' },
      { stt: 13, field: 'MA_LYDO_VVIEN', dataType: 'Chuỗi', maxLength: '2', description: 'Mã lý do vào viện', required: 'OPTIONAL' },
      { stt: 14, field: 'MA_NOI_CHUYEN', dataType: 'Chuỗi', maxLength: '5', description: 'Mã nơi chuyển đi', required: 'OPTIONAL' },
      { stt: 15, field: 'NGAY_VAO', dataType: 'Chuỗi', maxLength: '12', description: 'Ngày giờ vào viện (YYYYMMDDHHmm)', required: 'REQUIRED', isUniqueKey: true },
      { stt: 16, field: 'NGAY_RA', dataType: 'Chuỗi', maxLength: '12', description: 'Ngày giờ ra viện (YYYYMMDDHHmm)', required: 'REQUIRED', isUniqueKey: true },
      { stt: 17, field: 'SO_NGAY_DTRI', dataType: 'Số', maxLength: '4', description: 'Số ngày điều trị', required: 'REQUIRED' },
      { stt: 18, field: 'KET_QUA_DTRI', dataType: 'Số', maxLength: '1', description: 'Kết quả điều trị', required: 'OPTIONAL' },
      { stt: 19, field: 'TINH_TRANG_RV', dataType: 'Số', maxLength: '1', description: 'Tình trạng ra viện', required: 'OPTIONAL' },
      { stt: 20, field: 'T_TONGCHI', dataType: 'Số', maxLength: '15', description: 'Tổng chi phí (tự ánh xạ sang T_TONGCHI_BV)', required: 'REQUIRED' },
      { stt: 21, field: 'T_XN', dataType: 'Số', maxLength: '15', description: 'Tiền xét nghiệm', required: 'OPTIONAL' },
      { stt: 22, field: 'T_CDHA', dataType: 'Số', maxLength: '15', description: 'Tiền chẩn đoán hình ảnh', required: 'OPTIONAL' },
      { stt: 23, field: 'T_THUOC', dataType: 'Số', maxLength: '15', description: 'Tiền thuốc', required: 'OPTIONAL' },
      { stt: 24, field: 'T_MAU', dataType: 'Số', maxLength: '15', description: 'Tiền máu', required: 'OPTIONAL' },
      { stt: 25, field: 'T_PTTT', dataType: 'Số', maxLength: '15', description: 'Tiền phẫu thuật, thủ thuật', required: 'OPTIONAL' },
      { stt: 26, field: 'T_VTYT', dataType: 'Số', maxLength: '15', description: 'Tiền vật tư y tế', required: 'OPTIONAL' },
      { stt: 27, field: 'T_DVKT_TYLE', dataType: 'Số', maxLength: '15', description: 'Tiền DVKT thanh toán theo tỷ lệ', required: 'OPTIONAL' },
      { stt: 28, field: 'T_THUOC_TYLE', dataType: 'Số', maxLength: '15', description: 'Tiền thuốc thanh toán theo tỷ lệ', required: 'OPTIONAL' },
      { stt: 29, field: 'T_VTYT_TYLE', dataType: 'Số', maxLength: '15', description: 'Tiền VTYT thanh toán theo tỷ lệ', required: 'OPTIONAL' },
      { stt: 30, field: 'T_KHAM', dataType: 'Số', maxLength: '15', description: 'Tiền khám bệnh', required: 'OPTIONAL' },
      { stt: 31, field: 'T_GIUONG', dataType: 'Số', maxLength: '15', description: 'Tiền giường bệnh', required: 'OPTIONAL' },
      { stt: 32, field: 'T_VCHUYEN', dataType: 'Số', maxLength: '15', description: 'Tiền vận chuyển', required: 'OPTIONAL' },
      { stt: 33, field: 'T_BNTT', dataType: 'Số', maxLength: '15', description: 'Tiền bệnh nhân tự trả / cùng chi trả', required: 'REQUIRED' },
      { stt: 34, field: 'T_BHTT', dataType: 'Số', maxLength: '15', description: 'Tiền quỹ BHYT thanh toán', required: 'REQUIRED' },
      { stt: 35, field: 'T_NGOAIDS', dataType: 'Số', maxLength: '15', description: 'Tiền ngoài định suất', required: 'OPTIONAL' },
      { stt: 36, field: 'MA_KHOA', dataType: 'Chuỗi', maxLength: '50', description: 'Mã khoa điều trị', required: 'OPTIONAL' },
      { stt: 37, field: 'NAM_QT', dataType: 'Số', maxLength: '4', description: 'Năm quyết toán', required: 'REQUIRED' },
      { stt: 38, field: 'THANG_QT', dataType: 'Số', maxLength: '2', description: 'Tháng quyết toán', required: 'REQUIRED' },
      { stt: 39, field: 'MA_KHUVUC', dataType: 'Chuỗi', maxLength: '5', description: 'Mã khu vực', required: 'OPTIONAL' },
      { stt: 40, field: 'MA_LOAIKCB', dataType: 'Chuỗi', maxLength: '2', description: 'Mã loại KCB (tự ánh xạ sang MA_LOAI_KCB)', required: 'REQUIRED' },
      { stt: 41, field: 'MA_CSKCB', dataType: 'Chuỗi', maxLength: '5', description: 'Mã cơ sở KCB', required: 'REQUIRED' },
      { stt: 42, field: 'T_NGUONKHAC', dataType: 'Số', maxLength: '15', description: 'Nguồn tài trợ, viện trợ khác', required: 'OPTIONAL' },
    ],
  },
];

export function getTt12GuideById(id: string): Tt12TableGuideSpec | undefined {
  return TT12_FIELD_GUIDES.find(g => g.id === id);
}

// Ánh xạ cột tương đương cho Bảng 4 schema cũ (14 cột) và THUOCPX_STT khi tra diễn giải
const FALLBACK_FIELD_GUIDE_ALIAS: Record<string, { refGuideId: Tt12GuideId; refField: string }> = {
  MA_TBYT: { refGuideId: 'BANG_4', refField: 'MA_VAT_TU' },
  TEN_TBYT: { refGuideId: 'BANG_4', refField: 'TEN_VAT_TU' },
  KY_HIEU: { refGuideId: 'BANG_6', refField: 'KY_HIEU' },
  CONGTY_SX: { refGuideId: 'BANG_6', refField: 'CONGTY_SX' },
  NAM_SX: { refGuideId: 'BANG_6', refField: 'NAM_SX' },
  NAM_SD: { refGuideId: 'BANG_6', refField: 'NAM_SD' },
  HD_TU: { refGuideId: 'BANG_6', refField: 'HD_TU' },
  HD_DEN: { refGuideId: 'BANG_6', refField: 'HD_DEN' },
  THUOCPX_STT: { refGuideId: 'BANG_5', refField: 'STT' },
};

const EXTRA_FIELD_GUIDE_OVERRIDES: Record<string, Tt12FieldGuideItem> = {
  THUOCPX_STT: {
    stt: 0,
    field: 'THUOCPX_STT',
    dataType: 'Số',
    maxLength: '6',
    description: 'Số thứ tự thuốc phóng xạ, chất đánh dấu sử dụng trong dịch vụ kỹ thuật',
    required: 'OPTIONAL',
  },
};

function findFieldGuide(guideId: Tt12GuideId | undefined, colName: string): Tt12FieldGuideItem | undefined {
  const upper = colName.trim().toUpperCase();
  if (EXTRA_FIELD_GUIDE_OVERRIDES[upper]) {
    return EXTRA_FIELD_GUIDE_OVERRIDES[upper];
  }
  if (guideId) {
    const spec = getTt12GuideById(guideId);
    const exact = spec?.fields.find(f => f.field.toUpperCase() === upper);
    if (exact) return exact;
  }
  const alias = FALLBACK_FIELD_GUIDE_ALIAS[upper];
  if (alias) {
    const refSpec = getTt12GuideById(alias.refGuideId);
    return refSpec?.fields.find(f => f.field.toUpperCase() === alias.refField);
  }
  for (const spec of TT12_FIELD_GUIDES) {
    const found = spec.fields.find(f => f.field.toUpperCase() === upper);
    if (found) return found;
  }
  return undefined;
}

function forceAllCellsText(ws: XLSX.WorkSheet): void {
  const ref = ws['!ref'];
  if (!ref) return;
  const range = XLSX.utils.decode_range(ref);
  for (let R = range.s.r; R <= range.e.r; R++) {
    for (let C = range.s.c; C <= range.e.c; C++) {
      const addr = XLSX.utils.encode_cell({ r: R, c: C });
      const cell = ws[addr];
      if (cell) {
        cell.t = 's';
        cell.v = String(cell.v ?? '');
        cell.z = '@';
      }
    }
  }
}

/**
 * Tạo Workbook Excel mẫu gồm 2 sheet:
 *  - Sheet 1: `Mau_Nhap_Lieu` (chỉ dòng tiêu đề chuẩn, định dạng Text '@')
 *  - Sheet 2: `Huong_Dan` (diễn giải chi tiết từng trường theo Thông tư 12/2026/TT-BTC)
 */
export function buildTt12TemplateWorkbookWithGuide(opts: {
  tableCode: string;
  tableName: string;
  templateFileName: string;
  inputColumns: string[];
  guideId?: Tt12GuideId;
}): { wb: XLSX.WorkBook; fileName: string } {
  const guideId = (opts.guideId || opts.tableCode) as Tt12GuideId;
  const cols = opts.inputColumns;

  // Sheet 1: Mẫu nhập liệu
  const wsInput = XLSX.utils.aoa_to_sheet([cols]);
  forceAllCellsText(wsInput);
  wsInput['!cols'] = cols.map(c => ({ wch: Math.max(14, c.length + 5) }));
  wsInput['!freeze'] = { xSplit: 0, ySplit: 1 };

  // Sheet 2: Hướng dẫn diễn giải từng trường
  const guideHeader = [
    'STT',
    'Chỉ tiêu',
    'Định dạng',
    'Kích thước',
    'Diễn giải',
    'Bắt buộc',
    'Trùng',
    'Ghi chú BS',
  ];

  const guideAoa: string[][] = [
    [`HƯỚNG DẪN NHẬP LIỆU & DIỄN GIẢI TỪNG TRƯỜNG — ${opts.tableName}`],
    [
      'Lưu ý: Nhập dữ liệu bắt đầu từ dòng 2 tại Sheet "Mau_Nhap_Lieu" (giữ nguyên dòng tiêu đề cột ở dòng 1). Khi bấm "Nhập Excel" trên phần mềm, Sheet "Huong_Dan" này sẽ tự động được bỏ qua.',
    ],
    [],
    guideHeader,
  ];

  cols.forEach((colName, idx) => {
    const info = findFieldGuide(guideId, colName);
    const reqText = !info
      ? ''
      : info.required === 'REQUIRED'
        ? 'BẮT BUỘC'
        : info.required === 'OPTIONAL'
          ? ''
          : info.required;
    guideAoa.push([
      String(idx + 1),
      colName,
      info?.dataType || '',
      info?.maxLength || '',
      info?.description || '',
      reqText,
      info?.isUniqueKey ? 'TRÙNG' : '',
      info?.extraNote || '',
    ]);
  });

  const wsGuide = XLSX.utils.aoa_to_sheet(guideAoa);
  forceAllCellsText(wsGuide);
  wsGuide['!cols'] = [
    { wch: 6 },
    { wch: 24 },
    { wch: 11 },
    { wch: 11 },
    { wch: 58 },
    { wch: 26 },
    { wch: 10 },
    { wch: 50 },
  ];
  wsGuide['!freeze'] = { xSplit: 0, ySplit: 4 };
  wsGuide['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 7 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 7 } },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, wsInput, 'Mau_Nhap_Lieu');
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Huong_Dan');

  const outName = opts.templateFileName.endsWith('.xlsx')
    ? opts.templateFileName
    : `${opts.tableCode}_MauChuan.xlsx`;

  return { wb, fileName: outName };
}

/**
 * Tải trực tiếp file Excel mẫu 2 sheet theo đúng cấu trúc chính thức của một bảng trong Tab Hướng dẫn
 */
export function downloadTt12GuideExcelTemplate(guideId: Tt12GuideId): { fileName: string } {
  const spec = getTt12GuideById(guideId);
  if (!spec) {
    throw new Error(`Không tìm thấy hướng dẫn cho mã bảng "${guideId}".`);
  }
  const { wb, fileName } = buildTt12TemplateWorkbookWithGuide({
    tableCode: spec.id,
    tableName: spec.title,
    templateFileName: spec.fileName,
    inputColumns: spec.fields.map(f => f.field),
    guideId: spec.id,
  });
  XLSX.writeFile(wb, fileName);
  return { fileName };
}
