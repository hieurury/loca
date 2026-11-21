# Mobile — Task191
Ngày 2026-11-07. Đợt đầu bổ sung hồ sơ phương tiện; không tuyên bố toàn bộ Mobile hoàn tất.

## Thay đổi
- Flutter form phương tiện trong đăng ký/chỉnh sửa hồ sơ: mô tả, số chỗ, khu vực nhập tay, giá tham khảo từ/đến/đơn vị.
- Kiểm tra dữ liệu trước gửi xét duyệt. Không cấp module/capacity hoặc tự duyệt.
- Giữ nguyên tuyến và biểu phí delivery; cho xóa trường tùy chọn, giữ bản nháp khi cuộn.

## Runtime và tài khoản
API http://localhost:3000/ping trả200; Flutter Web http://localhost:5173 đã mở và bản đồ tải được. Không Android/iOS kết nối.

[Kiểm tra tài khoản](account-checks.json) dùng số thứ tự bảng riêng, không credential:11/12 tài khoản đăng nhập và đọc auth/me, types, services/mine/discovery thành công, logout200. Tài khoản Chuyển trọ Ninh Kiều2 trả401; không tự sửa/tạo. Alias xích lô đối chiếu mapping hiện có, không thay credential. Không tạo dữ liệu nghiệp vụ thử.

## Kiểm chứng
-51/51 Flutter tests toàn bộ đạt;3/3 tests transport sau bổ sung regression giữ bản nháp khi cuộn đạt (tổng52test hiện có).
-Analyzer vòng cuối: không issue.
-Build Flutter Web exit0.
-Còn nghiệm thu UI editor; chưa gửi sửa hồ sơ thật hoặc thử toàn trình giao hàng hai phía trong phiên này.

## Bổ sung control bản đồ
Theo yêu cầu tiếp: khung IAB390×844; thêm Phóng to/Thu nhỏ vào WorkspaceMapTools, nối GoongMapViewState.zoomBy(±1), dùng giới hạn zoom4–20 hiện có và giữ tâm camera. Flutter analyzer không issue;13workspace tests đạt;git diff --check đạt. Sửa map_workspace_chrome.dart và mobile_workspace.dart, giữ control bán kính/theme.

## Sửa khám phá và khung preview thực sự
- Người dùng báo ảnh màn hình vẫn rộng: viewport của công cụ chỉ có hiệu lực trong lúc kiểm thử. Đã chuyển tab sang `/preview.html` có iframe390×844 cố định, để người dùng thấy khung mobile ngay trong pane rộng.
- Tái hiện click thẻ: callback mở rồi callback map đóng sau10ms. Thêm DOM surface trong suốt phía dưới Material của MapFloatingSurface bằng HtmlElementView.fromTagName(isVisible:false), chỉ Web, để chặn sự kiện xuyên xuống MapLibre; không dependency mới. Native giữ cây widget cũ ngoài Stack.
- Analyzer không issue,13workspace tests và diff check đạt. Browser thật mở→thu gọn→mở lại đạt; danh sách3địa điểm hiển thị ổn định, không tạo dữ liệu nghiệp vụ. [Ảnh](mobile-discovery-fixed.png).

## Nền bản đồ không POI mặc định — Web/Mobile
Theo yêu cầu người dùng: ẩn lớp symbolPOI do Goong cung cấp, giữ đường/sông/tên đường và dữ liệu/marker LOCA. Web dùng utils/basemap.ts tại GoongMap (load/style.load), ServiceRouteMap và bản đồ chọn vị trí RegisterServicePage. Flutter GoongMapView đọc style sau styleLoaded và tắt visibility các lớpPOI trước đồng bộ annotations; đổi sáng/tối áp dụng lại. Không đổi API/DB/dependency hoặc khóa bản đồ.

Web build/typecheck exit0;Flutter analyzer không issue;MobileWeb nền sáng/tối quan sát không còn POI. Chưa kiểm chứng thiết bị native hoặc WebUI riêng trong lần sửa này. [Ảnh nền sạch](basemap-no-poi.png).

## Bố cục chọn marker theo ảnh người dùng
- Sửa camera offset: dùng worldtile512px củaMapLibre và phép chiếuMercator chính xác, thay hệ số256px khiến marker bị đẩy sát mép trên. Điểm chọn đặt ở26%chiều cao viewport trên màn hình hẹp; panel chi tiết cao52%, bắt đầu gần giữa màn hình.
- Đồng bộ chọn địa điểm/dịch vụ; bỏ lệnhanimateTo thứhai trong danh sáchdịchvụ từng ghiđèoffset. Nội dungpanel vẫncuộn.
- Analyzer khôngissue;13workspace tests vàdiffcheckđạt. Browser390×844 chọnBếnNinhKiềutừdanhsách và marker/thu gọn–chọn lại đãxem,khôngkéomap. [Ảnh](selected-marker-layout.png). Chưathiếtbịnative.

## Radar du lịch, thumbnail và vị trí TEST/GPS
- Mobile truy vấn bbox radar có phân trang, lọc tiếp khoảng cách theo tâm/bán kính. Danh sách, marker, số lượng và phân loại dùng tập trong radar. Tải lại khi bán kính/GPS/tài khoản thay đổi; phản hồi cũ không ghi đè mới.
- Thumbnail48×48ClipOval;widget test kiểm chứng kích thước không elip.
- [Cấu hình vị trí](../../architecture/mobile-test-location.md): GPS mặc định; fixture chỉdebug opt-in,release bỏqua. Runtime5173 hiện bậtTEST và có nhãn rõ. Vị trí theoIDtài khoản;guest dùng điểm khách đãcấp. Khôngpub vịtrífixture lênGPS/presence. Khôngcredential trongapp/repo.
- Công cụprepare-test-locations đọc bảng12:10tài khoản cótọađộ/login được;1account401;1khôngtọađộ. Không tựtạo account/điểm. Filedefine riêng tại/tmp,khôngđưa vào bằngchứng.
-54/54Fluttertestsđạt;analyzer cuối khôngissue,scriptnodecheck/diffcheckđạt. Browser thực:radar3km1địađiểm,1km0địađiểm;thumbnailtròn vànhãnTESTđãxem. [Ảnh](radar-test-location.png). ChưaGPS/thiếtbịthật,khôngnghiệmthuUIđăngnhậptừngaccounttrongđợtnày.

## Danh sách radar hợp nhất
Theo phản hồi user: một danh sáchKhám pháquanhđây, một tổng kết quả và một trạng thái rỗng/tải lại. RadarResults trộn địa điểm+dịch vụ theo khoảng cách tăng dần; từngmục cóbadgeDu lịch/Dịch vụ vàgiữcallbackchi tiếtđúngloại. Dùngbộlọclayerphíatrên, bỏhaiheading/hainhóm/cụmfilterriêngtrongpanel. Thumbtròn48pxvàfallbackảnhHTMLWebgiữnguyên.
Analyzer khôngissue,54testsđạt;browserMobile390×844đãxem danh sáchmộtmụcdu lịch,khôngcódịchvụthậtonlineđểquan sátbadgeDịch vụtrongruntimephiênnày. KhôngDB/dependency. [Ảnh](unified-radar.png).

- Theo yêu cầu tiếp: panel danh sách radar cố định50%viewport khi mở, ítkếtquảgiữtrốngphíadưới;badge chuyển sanghàngtênphíaphải. Analyzer khôngissue/diffcheckđạt;browser390×844với2kếtquảđãxem. [Ảnh](radar-half-height.png).

- Theo yêu cầu mới: bỏ nhãn TEST/vịtríthiếtlậpsẵn khỏi header vàtooltipcontrol. Fixture chỉ được bật trênWebdebuglocalhost/127.0.0.1/::1; native/release luônGPS dùcódefine. Previewlocaltiếptụctestnhưcũ;khôngtựchuyểnsangchạythật. Đãhotreload;analyzer/diffcheckđạt.

## Toggle radar và camera/marker
- Nút bán kính nhấn luân phiên1→3→5→10→1km, khôngmenuSelect. Vùngradarfillteal+outline hiện trongmap khi khámphá/cóvịtrí;ẩntrongfocusdelivery/chitiết/phiên.
- fitRadar dùngpolygonthật+Mercatorcanhcamera450ms, chừatopheader148px,controlphải84px vàpanelđangmở50%hoặcthẻdưới18%. Ápdụngsautảistylevàkhitoggle.
- Marker mới/đổibánkính hiệnstagger+fade/scale/offsetnhẹ;khôngreplaymỗi5spoll. Tốiđa16markerchạymotion,phầncònlạihiệnngay;reducedmotionbỏmarkeranimation. Khicậpnhậtngắtanimationphảiphụchồihiểnthịcuối.
-54tests/analyzer/diffđạt. Browser390×844 kiểmtra10→1→3→5km,đóng/mởpanelvàvùngradar/camera/markerđầyđủ;họtreloadthêmfieldgâylỗistatecũđãkhởitạo lạiphiên,khôngcònlỗimớisauđổi. [Ảnh](radar-toggle.png). KhôngDB/dependency, chưaGPSdevice.

## Gom nhóm marker và sửa nhãn lệch panel
- Theo ảnh user: panelChùaNamNhã nhưng bubbleBếnNinhKiều. Ảnhbubble cũdùngIDloca-selectionchung;đãđổiIDtheoserviceID+tên/danhmục,giữidentityrowtheoID. KhôngsửaDB/tọađộđãlưu.
- GroupMapMarkers theo khoảngcách52pxtrênWebMercator,khôngloạiđiểmkhizoomout. Mỗimụcđúngmộtnhóm,counttổnggiữđủIDs;cameraidleđồngbộtheozoom. Nhómnhỏ≤12chạmbungmarkerxungquanhtâmvớidây nối,chọntrảvềtọađộgốckhôngsửadữliệu. Nhóm>12mởdanhsáchchọnđểkhôngtrànmànhình. Đổizoom/chạmmapthu nhómtrởlại.
-56/56Fluttertests/analyzer/diffđạt;2testsclustermới kiểmtragiữđủIDs/táchtheozoom/trùngtọađộ/khôngmutateđiểmgốc. Browserthậtzoomout→nhóm3→bung3→chọnĐìnhBìnhThủy→chuyểnChùaNamNhãđạt;tênbubble/panelđãkhớp. [Bungnhóm](cluster-expanded.png),[nhãnkhớp](marker-label-match.png). Chưathiếtbịnative/nhóm>12runtime.
- TogglebánkínhdùngTextButtonthayInkWellđểactionsemanticrõràng. Khôngdependency/DBtest.

## Thay thế bung nhóm bằng zoom phân cấp theo yêu cầu mới
- Hành vi hiện hành: một hìnhtrònteal,sốđếmgiữa. Chạmnhómtìmzoomđầutiên làmnhómchia(từngbước.5zoom),cameraanimateđếnnhóm;giữnhómconđểchạmtiếpđếnmarkerlẻ. Bỏhoàntoànspiderfy/dâynối/đổivịtríhiểnthị. Khôngmởdanhsáchvìcount>12nữa;chỉfallbackdanhsáchkhiđãzoom20màtọađộvẫntrùngkhôngthểtách.
- Analyzer sạch,3testsnhómđạt,gồmdữliệu4→3+1→táchtiếp. Browserthật3→2+1→2markerlẻđạt. [Nhómtròn](cluster-circle.png),[nhómcon](cluster-children.png),[markerlẻ](cluster-singles.png). KhôngDB/dependency.

## Trang tài khoản riêng và quản lý dịch vụ — 2026-11-07

- Thay account bottomsheet bằng route riêng; trang thông tin cá nhân cho phép cập nhật họ tên, điện thoại, giới tính; email chỉ đọc. Danh sách dịch vụ lấy `/services/my` phân trang, có duyệt/bản sửa chờ/lý do từ chối, công tắc trực tuyến và lựa chọn trạng thái phục vụ.
- Đăng ký/sửa đi vào editor hiện có, xóa qua xác nhận riêng và API soft-delete. Action sheet có vùng chạm rõ; chỉ hiện cài đặt nhận yêu cầu với service có cấu hình module. Bỏ nút hoạt động/sửa hồ sơ trùng trong cấu hình nâng cao; quản lý từ marker cũng đi tới trang tài khoản.
- Trợ năng: tooltip theo dịch vụ, tách các nút/switch thành nút semantics riêng (không gộp cả service card thành một nút), bỏ đọc chữ viết tắt avatar, thông báo lỗi live region, bố cục cuộn và action sheet cuộn khi màn hình thấp/chữ lớn.
- Kiểm chứng: toàn bộ 62 Flutter tests đạt sau tích hợp; analyzer sạch. Sau chỉnh lọc module/semantics, 5 account tests và analyzer chạy lại đạt. Account tests dùng HTTP mock, bao gồm toggle/status bị từ chối giữ trạng thái, chưa duyệt không bật, route sửa/đăng ký khác nhau, hủy/xác nhận xóa, validate/lưu cá nhân, 320px chữ 160% và guideline nhãn/vùng chạm Android.
- Browser390×844 với tài khoản tiệm trái cây: tải danh sách thật; vào editor sửa và trang cá nhân; xem action sheet, xác nhận xóa rồi Giữ lại; mở lựa chọn trạng thái rồi đóng. Không gửi sửa hồ sơ/xóa dịch vụ thật. Ảnh [trang tài khoản](account-page.png). Chưa kiểm chứng Android/iOS hoặc screen reader vật lý; không tuyên bố toàn bộ Mobile đã hoàn tất.

## Thiết kế lại theo phản hồi: hồ sơ làm tâm điểm

Bố cục mới hiển thị ảnh bìa 148px, avatar tròn 88px chồng lên mép ảnh, tên nổi bật và email/điện thoại/giới tính/ngày tham gia ngay trên trang. Ảnh lấy từ avatarUrl/backgroundUrl của hồ sơ; thiếu/lỗi ảnh có fallback, không gán ảnh giả vào tài khoản. Nút sửa hồ sơ ở bên phải avatar; khi chữ lớn dùng nút bút có tooltip để tránh đè avatar.

Dịch vụ là phần bên dưới: mỗi dịch vụ một hàng có tên/loại/duyệt ở trái; công tắc trực tuyến, menu sửa/xóa và nút trạng thái ở cột phải. Bỏ khung card và các hàng điều khiển lớn. Đăng ký mới đặt cùng tiêu đề phần dịch vụ. API và quy tắc duyệt/ownership giữ nguyên.

8 account tests đạt; analyzer sạch, diff check đạt. Có kiểm tra 320/390px và ngang844×390, chữ160%, vùng chạm48px và vị trí điều khiển bên phải. Browser tài khoản thật đã kiểm tra cây UI với thông tin liên hệ được che trong kết quả. Ảnh review dùng HTTP mock và liên hệ giả lập để không đưa email tài khoản được giữ vào ảnh: [390px](account-profile-390.png), [320px](account-profile-320.png), [ngang](account-profile-landscape.png). Chưa thử thiết bị vật lý.

## Marker bản thân: địa chỉ và bật/tắt nhanh

Chạm self marker mở sheet “Vị trí của bạn”, reverse địa chỉ từ vị trí marker đang dùng; không dùng địa chỉ đăng ký dịch vụ. Hiển thị tối đa2dịchvụ sở hữu, gồm ngoại tuyến để bật nhanh; service chưa duyệt/đình chỉ không bật được. Có lối quản lý đầy đủ; guest vẫn xem địa chỉ. Địa chỉ và danh sách tải độc lập, có retry; lỗi toggle giữ trạng thái cũ.

4 tests mới đạt cho tọa độ lookup/limit2, body/status error và quyền duyệt, guest, lỗi reverse không che service,320px/chữ160% và vùngchạm/nhãn. Analyzer/diffcheck đạt. Browser tiệm trái cây chạm selfmarker mởđịa chỉhiện tại +dịchvụ/côngtắcđạt, không ghi trạng thái dịch vụ thật. [Ảnh](self-marker-quick.png). Không thay fixture/GPS/DB.

## Chỉ đường: đủ hai đầu mút trong vùng trống

Camera lấy cả origin/destination thực và geometry đã snap; fit theo khung hình vẽ tuyến +marker/nhãn thay vì chỉ pin. Trừ vùng sheet52%/SafeArea; layout rộng dùng vùng trái panel392px. Căn giữa toàn bộ hình vẽ trong vùng trống, reset bearing/tilt, animate450ms. Refit sau resize200ms; không khóa camera khi người dùng tự pan/zoom. Cho minzoom0 để tuyến xa có thể nằm đủ.

40 tests mới chiếu ngược Mercator cho marker cố định/phương tiện ở320×640/390×844/844×390/1440×900 với tuyến ngang/dọc/chéo, xa và điểm trùng; kiểm tra toàn bộ painted bounds trong vùng không che và căn giữa chính xác. Toàn bộ109Flutter tests đạt, analyzer sạch. Browser390×844 route khách→tiệm trái cây đã xem; [ảnh](route-endpoints-fit.png). Không phát sinh yêu cầu/đổi dữ liệu dịch vụ, chưa GPS/device vật lý.

- Resize runtime390→320→390 đã xem: sau viewport ổn định200ms tự căn lại, giữ đủ hai marker và toàn tuyến trên sheet; [320px](route-endpoints-320.png).

## Thoát chỉ đường không để lại tuyến

Nguyên nhân: các callback đóng chỉ xóa lựa chọn dịch vụ/địa điểm, chưa xóa `_route`; callback chạm map cũng chưa hủy request Directions đang chờ. Gom về `_closeMapPanel` và `_clearDirections`: xóa route/loading/focus/highlight, tăng phiên route để bỏ response trả muộn. Map bỏ camera frame và hủy timer refit khi routePoints rỗng; thoát tuyến thực sự trả camera về radar. Chạm map bình thường không tự căn lại radar.

Hai regression tests dùng workspace thật với map platform/GPS/HTTP giả lập: tải tuyến→đóng chi tiết; đang tải→chạm map→response trả sau. Cả hai kiểm tra routePoints rỗng, selection bị xóa, radar trở lại và response muộn không phục hồi tuyến. Toàn111tests đạt, sau guard camera kiểm tra lại2tests/analyzer đạt. Browser mở tuyến→đóng đã xem không còn đường và camera về radar10km: [ảnh](route-exit-cleared.png). Không thay dữ liệu dịch vụ/yêu cầu hoặc nguồn vị trí.
