# Control design decisions

Question: người/xe nào đang phát vị trí, và làm sao chạy/dừng nó?

Objects:9actor trong10account được user yêu cầu (Admin không mô phỏng);5phương tiện có đường đi (2motion,3route),3cửa hàng và1khách đứng yên. Tours có8/7điểm, bus22; mọi stops rỗng. Không lấy số trong UI làm dữ liệu viết tay.

Framed-sheet cho công cụ vận hành: sidebar chọn actor trên nền xanh nhạt LOCA, một sheet trắng có controls và map, không iconcard/KPI giả. Giữ Be Vietnam Prolocal và palette hiện có. Nội dung đặc trưng là tuyến/đường mô phỏng theo đúng tọa độ Cần Thơ. Mobile dùng dropdown đủ9actor, không buộc kéo ngang qua tên dài.

Control gần tên actor, chọnxe không phát vị trí. Preview rõreadonly với nút chạy khóa. Chỉ vẽ line từDirections; khi chưa tải không nối thẳng các waypoint. Unitskm/h, lastsenttime, count, progress đều lấy từ cùngstate. Vị trí chỉ hiển thị là đãphát sau request thành công.

CUA preview1440×900/768×1024/390×844: không tràn ngang; fontcomputed đúng; chọnbus và mởlist đủ22điểm. Không phải nghiệmthu phátGPS/Directions thật. Không dùng inspectorCLI vì browserautomation phải quaCUA. Source lint0FAIL/0WARN.
