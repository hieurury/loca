# Công việc 191–200

## Task191 — Bổ sung chức năng Mobile và chạy thử
- Nhận: 2026-11-07. Trạng thái: Đang làm.
- Yêu cầu: bổ sung Mobile, bật server/chạy dự án và thử với tài khoản người dùng đã cấp.
- Phạm vi đợt đầu: tiếp tục phần editor trường riêng còn thiếu từ Task189; Flutter hiện có, không schema/dependency/migration. Dữ liệu hồ sơ được xét duyệt qua API hiện hành.
- Đã sửa: service_profile_screen.dart tích hợp transport_profile_fields.dart: mô tả phương tiện, số chỗ, khu vực/hành trình nhập tay, giá từ/đến/đơn vị; kiểm tra số chỗ nguyên 1–60, giá không âm/giới hạn/quan hệ và đơn vị. Xóa trường tùy chọn phải loại giá trị cũ; giữ tuyến và biểu phí/metadata chưa chỉnh. Form giữ trạng thái khi cuộn.
- Kiểm tra: analyzer không issue trước kiểm tra cuối; 51/51 tests toàn bộ và analyzer không issue đạt; 3/3 transport tests gồm regression giữ bản nháp khi cuộn đạt. BuildWeb exit0.
- Runtime: API3000, Flutter Web5173 được khởi động. API synchronize=false; không migration. Bản đồ Goong đã quan sát qua IAB.
- Tài khoản: đọc bảng riêng đủ12, dùng alias xích lô đã tồn tại trong account-seed-159; 11 login/me/types/provider services/mine/discovery/logout HTTP200. Chuyển trọ Ninh Kiều2 HTTP401, phù hợp ghi nhận Task183 rằng chưa tạo account; không tự tạo/reset credential.
- Không tạo yêu cầu/hồ sơ nghiệp vụ mới hoặc thay tài khoản. Auth có tạo/thu hồi phiên theo login/logout chuẩn.
- Còn: nghiệm thu UI editor với owner, kiểm thử toàn trình gửi/nhận hai phía trên runtime, các editor loại khác và Android/iOS thật. Chưa có thiết bị Android/iOS kết nối.
- Bằng chứng: [review](../docs/reviews/mobile-191/README.md).
- Bổ sung theo user: đưa IAB về390×844; control +/− nối zoomBy±1 (giới hạn4–20 sẵn có). Analyzer và13workspace tests đạt, diff check đạt; khởi động lại Flutter5173 để phục vụ source mới.
- User báo khung vẫn rộng/thẻ khám phá không mở: tái hiện callback mở→map đóng10ms. Đã chặn click xuyên HTML map trong MapFloatingSurface chỉWeb, dùng Flutter API sẵn có; analyzer/13tests/diff đạt. Browser mở→đóng→mở lại đạt,ảnhreviewmobile-191. Tab chuyển `/preview.html` khungiframe390×844 cố định hiển thị cho user, thay viewport công cụ tạm. KhôngDB/dependency.
- User yêu cầu nền bản đồ không địa điểm mặc định cho Web/Mobile: tắt layer symbolPOI Goong khi tải/đổi style, giữ các lớp đường/sông/tên đường và overlayLOCA. Web3consumer chung helperbasemap.ts, FlutterGoongMapView áp dụng trongstyleLoaded. Webbuild/typecheck vàFlutteranalyzer đạt;MobileWeb sáng/tối đã xem. KhôngDB/dependency. WebUI riêng/native chưa nghiệm thu phiên này.
- User yêu cầu bố cục khi chọnmarker: panel52%chiềucao,marker ởvùngtrốngphíatrên. SửaMercatoroffset từtile256sang512,hai đầu vào địađiểm/dịchvụ vàbỏanimateTo lặp. Analyzer/13workspace tests/diffđạt;browser390×844BếnNinhKiềuđãxemkhôngkéomap. Ảnhreviewmobile-191/selected-marker-layout.png.
- User yêu cầu địađiểm trongradar/thumbnailtròn-vuông/vịtrítest táchGPS: Mobile thêmquerybbox+pagination+lọckhoảngcách,thumb48×48ClipOval,location_configdebugflagsvàscriptprepare-test-locations. Tài liệumobile-test-location.md chỉdẫnchuyểnversion;release dùngGPS,fixturekhôngpubGPS/presence. Runtime5173TESTtheobảng12 (10điểmđốichiếu,1loginlỗi,1khôngtọađộ);54tests/analyzer/scriptcheck/diffđạt. Browser3km1địađiểm→1km0địađiểm. ChưaGPS/device/UIloginđủ12;khôngDBnghiệpvụmới.
- User yêu cầu mộtlistkhámphá: thêmRadarResults, trộnplace/service sắptheokhoảngcách, badgeDu lịch/Dịch vụ; bỏhaiheading/hainhóm/filterriêng,peekhiệntổngkếtquả.54tests/analyzer/diffđạt;browser390×844đãxem,mụcserviceonlinethậtchưacóđểxembadgetrongruntime.
- UI tiếp theo user: listradar50%viewport,giữtrốngcuối;badgecùnghàngtênbênphải. Analyzer/diffcheckđạt,browser2mụcđãxem;ảnhradar-half-height.png.
- User chốtfixturechỉlocalWeb,thiếtbịthậtdùngGPSvàkhônghiệnnhãnTEST: bỏnhãnheader/tooltip,giớihạnmodekIsWeb+debug+loopback+define;native/releaseGPS. Cậpnậtmobile-test-location.md;hotreload/analyzer/diffđạt. Chạythậtkhingườidùngyêucầu.
- User yêu cầuradartoggle/mapcircle/autofit/markerpopup: đãđổi1→3→5→10cycle,fill+outline,fitRadar450mschừapanel/header/control,staggerrevealmarker+cancelfinalvisibility.54tests/analyzer/diffđạt,browser10→1→3→5kmvàpanelđãxem;ảnhreviewmobile-191/radar-toggle.png. Chưadeviceruntime.
- Useryêucầuzoomoutkhôngmấtmarker/clusterđếm/bungnhómvàsửalỗiảnh: thêmmarker_groups.darttheo52pxMercator,cameraidle cậpnhậtgroup,bung≤12vớidâynối,>12danhsáchchọn. BubbleIDriêngtheomục+nộidung sửaBếnNinhKiềulệchpanelChùaNamNhã;giữtọađộDB.56tests/analyzer/diffđạt,browsernhóm3→bung→chọn→đổimụctênkhớpđãxem. Ảnhreviewmobile-191/cluster-expanded.pngvàmarker-label-match.png. Chưanative/nhóm>12runtime.
- User đổi cáchcluster: thaybungmarker/dâynốibằngzoomphâncấp,mộtvòngtrònsốgiữa,chạmnhómzoomđếnlầntáchđầutiên,nhómconchạmtiếp. Bỏspiderfy;chỉdanhsáchfallbackđiểmtrùnghoàntoànởzoom20. Analyzer/3testsclusterđạt(test4→3+1→táchtiếp);browser3→2+1→markerlẻđạt. Ảnhcluster-circle/children/singles trongreviewmobile-191.
- Tiếp theo yêu cầu user: thay account bottomsheet bằng trang riêng, thông tin cá nhân và danh sách dịch vụ sở hữu; thao tác nhanh online/trạng thái, menu sửa/xóa và đăng ký mới. Dùng API sẵn có /auth/profile, /services/my và owner status/delete, không thay nghiệp vụ duyệt/ownership. Kiểm tra bằng mock không xóa/sửa dữ liệu tài khoản được giữ; nghiệm thu browser với tiệm trái cây. Đang triển khai/kiểm chứng.
- Trang account đã tích hợp AccountScreen/PersonalProfileScreen: route riêng, phân trang dịch vụ sở hữu, đăng ký/sửa/xóa có xác nhận, toggle online/trạng thái, khóa theo duyệt, cài đặt chỉ hiện đúng module. Semantics tách header/menu/switch/trạng thái, live error, action sheet cuộn; bỏ điều khiển trùng. 62tests toàn bộ đạt, sau chỉnh cuối5account tests/analyzer đạt. Browsertài khoản tiệm trái cây390×844 đã xem account/editor/cá nhân/menu/xác nhậnxóa→Giữlại/status→đóng;khôngsubmit hồ sơ/xóa thật. Bằng chứngreview/mobile-191/account-page.png. Còn device/GPS thật và nghiệm thu toàn trình Mobile.
- User chưa chấp nhận layout account trước: thiết kế lại profile làm tâm điểm với cover/avatar từ hồ sơ, hiện email/phone/gender/ngày tham gia; phần dịch vụ bên dưới là hàng phẳng, switch/menu/trạng thái bên phải. Không đổi API/DB;8accounttests/analyzer/diffđạt, kiểm tra320/390/ngang844,chữ160%,target48px. Ảnhreview account-profile-* dùng thông tin giả lập, không chépemail tài khoản thật. Runtime5173hotreload;chưadevice.
- User yêu cầu chạm marker bản thân hiện địa chỉ+≤2dịchvụ đểtoggle nhanh: SelfLocationSheet lấyreverse address/currentposition vàowner serviceslimit2;duyệtmớibật, lỗi giữstate,có accountlink/guestaddress/retry. onUserTap đổi từaccount sangsheet; F01 cập nhật theo yêu cầu hiện cảserviceoffline.4widgettests/analyzer/diffđạt;browserchạmmarker mởđịa chỉ+tiệmtráicâyđạt,khôngtoggle service thật. Không đổiGPS/localtest/API/DB;chưathiếtbịthật.
- User yêu cầu chỉ đường luôn đủ2đầumút/trungtâm/không bịsheetche: route_camera.dart fit theo paintedbounds tuyến+dot+pin/bubble, gồm origin/destination thật thay vì chỉ geometry đãsnap. SafeArea+sheet52%, rộngnépanel392px; resetbearing/tilt,animate450ms,debounceresize200ms,minzoom0đểfitđườngxa.40tests bao4kíchthước/5dạngtuyến/cốđịnh-phươngtiện, toàn109tests/analyzer/diffđạt. Browser390/320/resizevề390đãxem,ảnhroute-endpoints-fit/320. KhôngDB/vịtrítest/GPS/thaytuyến;chưanative.
- User báo thoát chỉ đường vẫn còn tuyến: callback đóng chỉ clear selected/place. Đã gom đóng chi tiết/destination/request/map về clearDirections, hủy version request đang chờ, clear loading/focus/highlight và camera refit timer; chỉ thoát tuyến thực sự mới fit lại radar. Toàn111tests đạt; kiểm tra lại2regression workspace về đóng tuyến đã tải và response về muộn/analyzer đạt. Browser mở tuyến→đóng không còn đường, radar10km phục hồi; ảnh route-exit-cleared.png. Không DB/API/GPS/business writes.


## Task192 — Kết nối vận chuyển ở mức hỗ trợ tiếp cận
- Nhận: 2026-11-10. Trạng thái: Hoàn thành phạm vi triển khai thử được duyệt; giới hạn nghiệm thu ghi bên dưới. Phân loại ARCHITECTURAL.
- Yêu cầu: nghiên cứu treo đơn, hủy sau nhận, một tài xế/một đơn và bằng chứng giao; lập kế hoạch cả UI/kiểm thử cho mục tiêu trong ngày.
- Đã làm: đối chiếu nguồn chính thức Ahamove/Uber Direct; đọc domain/service COLLECTION, upload ảnh và đặc tả liên quan. Lập [kế hoạch](../docs/architecture/freight-completion-plan-192.md) gồm phạm vi, ngưỡng đề xuất, giữ chỗ nguyên tử, sự cố/trả hàng, xác nhận độc lập, UI, test, chuyển tiếp và rủi ro thời gian.
- Không thống nhất cần duyệt: generic kết nối không là vận chuyển; bằng chứng hiện tùy chọn; F10 cho hủy sau ghép; FR07 30giây khác COLLECTION60giây. Chưa tự sửa Product.
- Thay đổi đợt này chỉ kế hoạch và chỉ mục task; không sửa runtime, API/UI, dữ liệu, dependency hay migration. Không phát sinh đơn kiểm thử.
- Kiểm chứng: kiểm tra nguồn đã đọc và diff/link tài liệu; không chạy tests/build cho thay đổi thuần tài liệu. Bằng chứng runtime trước đây không được coi là kiểm chứng ràng buộc mới.
- Điểm dừng ở giai đoạn lập kế hoạch: cần duyệt trước triển khai; đề xuất quản lý hành trình sâu chưa được triển khai và đã được thay bởi quyết định dưới đây.

- Chốt lại theo user10/11: LOCA chỉ hỗ trợ kết nối, xác nhận địa chỉ/nội dung/đề nghị, trao đổi riêng, kết thúc phiên và phản ánh; không điều hành giao hàng hoặc buộc ảnh/GPS/thời hạn giao. Người dùng đã yêu cầu triển khai thử.
- Đã triển khai API/Web/Flutter, nhãn Admin và tài liệu Product liên quan. Yêu cầu mới có workflow do server gán; khóa giao dịch theo owner, busy độc lập với việc khách kết thúc; provider chủ động sẵn sàng sau đóng. Lịch sử giữ nguyên.
- Kiểm chứng:233Web/62API/7Mobile tests đạt; analyzer sạch; API/Web/Admin build đạt;15kiểm chứng PostgreSQL cách ly đạt, DB tạm/container đã dọn, có receipt. Browserfixture hai vai/gửi tin/đóng/sẵn sàng/phản ánh,375/940/desktop và sáng/tối đã xem. [Bằng chứng, file và giới hạn](../docs/reviews/connection-192/README.md).
- Không sửa dữ liệu DB chính, tài khoản được giữ, .env, dependency/lockfile; không migration/commit/deploy. Chưa nghiệm thu native hoặc toàn trình Auth/HTTP/UI với DB chính; chưa hợp nhất busy với generic đặt xe/đội xe/lịch hẹn. Tiếp tục bằng việc user tạo yêu cầu mới trên hai trang5173/5174 và phản hồi trải nghiệm.

- Task192 UI tiếp theo: Quay lại nổi bật, chế độ chọn vị trí khóa UI phụ bằng inert/ẩn/làm mờ, giữ map và nút quay lại, Esc/Tab/focus và cancel nội bộ không mất nháp. HomePage/GoongMap/CSS/hai panel cập nhật;73Webtests/build/diffcheck đạt, CUA940/375 và giữ điểm đã kiểm chứng; không submit yêu cầu. [Ảnh và chi tiết](../docs/reviews/connection-192/README.md).


## Task193 — Kênh chat riêng, thu hồi khi kết thúc và phân loại thông báo
- Nhận10/11/2026; hoàn tất phạm vi triển khai thử11/11/2026. Trạng thái: Hoàn thành trong phạm vi được duyệt; giới hạn nghiệm thu bên dưới. Phân loại ARCHITECTURAL do quyền dữ liệu chat và realtime.
- User yêu cầu: chỉ chat trong kết nối; đóng ngay cùng phiên; sau đóng chỉ Admin xem lịch sử; sidebar tự reset; tab chat/lưu ý riêng, tin chưa đọc và phân loại thông báo.
- Quyết định: [thiết kế](../docs/architecture/connection-chat-193.md); thay quyền đọc lịch sử của thành viên sau đóng ở Task192. Tận dụng event/version/idempotency, không schema/migration.
- Phạm vi: API ACL/Socket.IO invalidation, Web sidebar chat/unread/toast/reset; Flutter thu hồi lịch sử/background và polling. Native chưa có Socket.IO, không thêm dependency.
- Chốt UI cuối: nút Mở kênh chat chuyển chính sidebar thành cửa sổ hội thoại; ẩn header/tab yêu cầu; Quay lại kết nối ở trên, bong bóng hai phía, ô soạn cố định dưới. Quay lại giữ nháp khi phiên còn mở.
- Kiểm chứng11/11:240Web/69API/8Flutter tests, Web/API build và Flutter analyzer đạt; Nest/Socket.IO cách ly chạy lại đạt. PostgreSQL RAM18checks của phiên trước đạt, DB/container đã dọn; không chạy lại DB trong đợt tiếp tục. Browser desktop/375px đã gửi tin, quay lại giữ nháp và provider đóng trong lúc khách giữ chat: reset Lịch sử, dọn nội dung/nháp/URL, mở lại không còn chat. [Bằng chứng/file/giới hạn](../docs/reviews/chat-193/README.md).
- Không tạo đơn/tài khoản hoặc sửa lịch sử DB chính; không .env/dependency/lockfile/migration/commit/deploy. Web realtime có poll dự phòng; Flutter1giây trong chat/5giây ngoài chat, chưa Socket.IO native/device thật hoặc toàn trình Auth/HTTP/UI với DB chính. API3000 và Web5173/5174 giữ chạy cho user thử.

- Phản hồi tiếp11/11 về giá: khôi phục giá tham khảo cấu hình shipper sau kết nối Web/Flutter, Web hiện biểu phí và tiền trên tuyến/màn hình xem đề nghị; thay nhãn điều kiện đã thống nhất bằng Ghi chú, giữ cả hai nguồn nếu khác nhau.242Webtests gồm18paneltests (thêm hai regression giá theo role),8Flutter/analyzer/Webbuild và CUA fixture giá15.000đ/4km đạt; xem [ảnh](../docs/reviews/chat-193/price-and-notes.png). Không sửa biểu phí/phiên thật hoặc schema.


## Task194 — Đồng bộ khả dụng shipper với phiên kết nối
- Nhận11/11/2026; Hoàn thành phạm vi sửa được duyệt; ARCHITECTURAL. User báo nút Tiếp tục bị khóa dù không có phiên đang xử lý, yêu cầu tự ngừng tiếp nhận khi nhận kết nối và tự bật lại khi kết thúc.
- Nguyên nhân source: busy còn tính providerBusy trong phiên đã COMPLETED, quy tắc Task192 cũ giữ bận đến setAvailable. [Thiết kế được duyệt theo yêu cầu mới](../docs/architecture/delivery-availability-194.md). Bảo toàn lịch sử, không migration/DB chính.

- Đã sửa: guard/danh sách chỉ tính phiên vận chuyển đang hoạt động, không giữ bận do cờ lịch sử. Nhận/chọn đề nghị tự BUSY các hồ sơ delivery của owner, kết thúc tự phục hồi trạng thái hệ thống đã đổi, giữ lựa chọn PAUSED/OFFLINE/tắt dịch vụ. Web đi tiếp nháp được, chặn gửi có lý do khi bận; Web/Flutter bỏ sẵn sàng thủ công sau đóng. Publish presence sau commit, không tự tạo online lease.
- Kiểm chứng:243Webtests và chạy lại19paneltests,84APItests liên quan,8Fluttertests/analyzer,2build đạt. PostgreSQL RAM26checks đạt, DB/container đã dọn. Browser khách thật đã chọn2điểm→Tiếp tục→Hàng hóa; không gửi đơn thật. [Bằng chứng/file/giới hạn](../docs/reviews/availability-194/README.md). Không DB chính/migration/.env/dependency/commit/deploy. API3000/Web5173/5174 giữ chạy; tiếp theo user thử nhận/kết thúc phiên mới.


## Task195 — Demo giao hộ, vị trí riêng và cách ly kênh
- Nhận11/11/2026; Hoàn thành phạm vi demo được duyệt; ARCHITECTURAL. Lấy tại vị trí hiện tại10.030595,105.768795, giao10.024970,105.775196, mô phỏng di chuyển/nhận/giao/thông báo và người ngoài không đọc/tác động kênh.
- [Thiết kế](../docs/architecture/connection-demo-195.md): PostgreSQL RAM/Nest thực, hai kênh và outsider, Web đọc vị trí riêng đã có API; tiến độ mô phỏng là thông báo trong chat, không đổi luồng kết nối thành app giao hàng. Không DB chính/migration.

- Đã triển khai: đọc/hiện vị trí riêng trong Web, invalidation metadata sau ghi/dừng; TTL/identity/epoch/close chặn hiện lại marker cũ. Bộ điều phối demo chạy hai kênh, role outsider/Admin tổng hợp, tuyến Directions bike thực và thông báo mô phỏng qua chat, không bổ sung quy trình điều hành giao hàng.
- Kiểm chứng:245Web/70APItests,2build/syntax/diff đạt. Sau crash đã khởi động schema sạch, chạy đủ56điểm tới đúng đích và30/30HTTP/JWT/Socket.IO/quyền sau đóng đạt; B vẫn mở độc lập. Tạm dừng/tiếp tục và Demo mới tạo ID A mới/23kiểm tra cách ly chạy lại đạt. [Review/giới hạn](../docs/reviews/connection-demo-195/README.md), [hướng dẫn chạy lại](../tools/simulator/connection-demo/README.md).
- Bàn giao: giữ API3015/DB RAMloca195/containerloca-task195-demo và Web5183/5184/5185 để user xem; lượt mới tạm dừng sau8điểm, bấm Tiếp tục. ID/phạm vi trong handoff/receipts, cleanup:false có chủ ý. Ctrl+C script sẽ dọn instance. Container các vòng cũ đã dọn; không sửa đơn/tài khoản/DB chính, .env/migration/dependency/lockfile/commit/deploy. API3000/Web5173/5174 cũng được khôi phục sau crash.

## Task196 — Hợp nhất hệ thống demo báo cáo
- Nhận và cập nhật 2026-11-11. Phạm vi dashboard và runtime demo riêng, dùng tài khoản người dùng cung cấp, dọn dữ liệu test xác minh được, review trước bàn giao.
- Dùng bản sao có lọc trong PostgreSQL/Redis tạm, API sản phẩm và web theo từng origin. Ghép trình mô phỏng hiện hữu, đặt trước, giao hộ và du lịch. Không đổi đặc tả sản phẩm hoặc chạy migration.
- DB chính có 11 tài khoản hoạt động khớp danh sách, 0 tài khoản hoạt động ngoài danh sách. Chuyển trọ Ninh Kiều 2 thiếu bản ghi hoạt động. Giữ Admin test đã xóa mềm có lịch sử phụ thuộc. Dọn Task121, QA157 (5 tài khoản test) và Task195. Xóa mềm bootstrap Task159 qua API, đăng nhập lại trả 401, giữ 8 hồ sơ duyệt và 18 nhật ký.
- Hoàn thành phạm vi demo và dọn test đã xác minh. 39 kiểm tra hồi quy, 14/14 kiểm tra mỗi lượt giao, đã thử đặt trước, chuyển động xích lô và danh mục du lịch. [Hướng dẫn](../tools/simulator/report/README.md) và [review](../docs/reviews/report-demo-196/README.md) ghi cách chạy, kiểm chứng và giới hạn.

## Task197 — Mốc lấy và giao hàng trong kết nối vận chuyển
- 2026-11-11. Yêu cầu bỏ nhắc bận khỏi chi tiết và ghim chat/thao tác tiến độ cho hai vai. Đặc tả trước giới hạn kết nối, yêu cầu mới cho phép người tham gia cập nhật ba mốc.
- Dùng lại trạng thái và các lệnh lấy/giao/xác nhận hiện có cho phiên mới lẫn phiên đang kết nối. Web dùng footer cố định, Mobile nhận trạng thái mới để không đóng chat giữa chừng. Chat và vị trí kết thúc khi khách xác nhận hoặc một bên kết thúc có lý do. Khôi phục khả dụng theo trạng thái do phiên đặt.
- Hoàn thành. 68 test API kết nối, 250 test Web, 8 test Mobile và 34 kiểm tra PostgreSQL cách ly đạt. Kiểm tra sidebar shipper trong trình duyệt khi cuộn và quay lại từ chat. Không ghi đơn thật hoặc chạy migration. Đã cập nhật đặc tả vận chuyển.

## Task198 — Tách bàn giao khỏi xác nhận hoàn tất
- Yêu cầu: báo giao kết thúc công việc của shipper và đóng kênh. Hai bên xem đơn ở Lịch sử. Khách xác nhận hoặc hệ thống tự hoàn tất sau 72 giờ nếu khách chưa phản ánh.
- Dùng trạng thái đã giao để chờ xác nhận sau khi đóng kênh. Giải phóng trạng thái bận do phiên đặt cùng giao dịch ghi mốc giao. Tác vụ định kỳ khóa phiên, kiểm tra phản ánh rồi mới tự hoàn tất. Các phiên đã giao cũ lấy mốc từ thời điểm cập nhật đã lưu. Không đổi schema.
- Luồng vận chuyển hiện hành kiểm tra GPS ở điểm lấy/giao, sai số tối đa 100 m, bán kính 150 m, mẫu trong 60 giây. Lịch sử giữ kết quả đối chiếu và liên hệ công khai có sẵn của dịch vụ. Vị trí do thiết bị gửi, không bảo đảm chống giả GPS. Chat đã đóng theo quyền hiện hành.
- Nghiệm thu 40 kiểm tra PostgreSQL tạm, 71 test API kết nối, 253 test Web và 8 test Flutter. Chưa thử GPS trên thiết bị thật.

## Task199 — Rà soát luồng dịch vụ di chuyển theo luồng giao hàng

- 2026-11-11. Đối chiếu luồng giao hàng Task197–198 với F08–F10 và đặc tả năng lực tiếp nhận. Áp dụng cách chuyển về Lịch sử khi phiên đang mở kết thúc. Đặt xe trực tiếp kết thúc kết nối khi hai bên xác nhận gặp nhau. Tài xế chủ động khôi phục khả dụng khi đã phục vụ xong.
- Web gắn đồng hồ, tuyến và bảng chờ với đúng yêu cầu đang mở. Đóng bảng dọn tuyến chờ và vẫn mở lại được từ trung tâm yêu cầu. Đưa điểm đón lên trước ước tính, cho khôi phục GPS sau khi chọn vị trí khác, bổ sung ảnh bìa và liên hệ công khai khi có dữ liệu.
- Mobile đặt trực tiếp theo điểm đón, kiểm tra khả năng tiếp nhận trước khi mở form, bỏ ghi chú rỗng khỏi yêu cầu gửi API, cập nhật tuyến của tài xế khi đổi điểm đón và dọn tuyến khi thoát. Yêu cầu từ tuyến đã chọn vẫn có điểm đến.
- API chỉ giải phóng chỗ và cập nhật khả dụng khi yêu cầu công khai chuyển sang hoàn tất lần đầu. Lặp xác nhận với yêu cầu cũ trả kết quả đã lưu.
- Kiểm chứng 256 test Web, 39 test API booking và 123 test Flutter. Build Web/API, phân tích tĩnh file Flutter đã sửa và kiểm tra diff đạt. Analyzer toàn Mobile báo 5 lint có sẵn ở phần giao hàng. Trình duyệt dùng dữ liệu trong bộ nhớ, đã thử đặt → chờ → hủy về Lịch sử và xem bảng ở 375 px. Chưa thử GPS trên thiết bị hoặc thực hiện chuyến với DB chính. Không chạy migration.

## Task200 — Quyền chức năng theo module và duyệt sức chứa

- 2026-11-12. Yêu cầu mới: tính năng do hệ thống triển khai, Admin gán cho loại hình, chủ dịch vụ bật cho từng dịch vụ. Sức chứa đặt xe do chủ dịch vụ đề xuất và Admin duyệt.
- Kế hoạch: kiểm tra quyền từ danh sách đến lúc tạo hoặc ghép nối. Tái sử dụng cấu hình module để lưu đề xuất. Mức sức chứa đang dùng và dữ liệu phiên cũ được bảo toàn. Cập nhật màn chủ dịch vụ trên Web/Mobile và màn duyệt trên Admin.
- Luồng công khai theo danh mục dùng module tương ứng. Luồng đặt trực tiếp và nhận giao hàng công khai dựa trên module mà dịch vụ được gán và đã bật, kể cả khi loại hình thuộc danh mục khác.
- Hồi quy cần kiểm tra module tắt, đề nghị bị chặn sau khi tắt module, đề xuất giữ nguyên sức chứa hiện tại, duyệt đúng đề xuất và bảo vệ số chuyến đang phục vụ.
- Kiểm chứng: 170 kiểm thử API và 63 kiểm thử Web liên quan đạt. Build API, Web và Admin đạt. PostgreSQL local chuẩn bị được ba truy vấn mới trong giao dịch chỉ đọc. Dart analyzer báo không có vấn đề trong ba file Mobile, sau đó thoát lỗi vì log telemetry chỉ đọc. Chưa nghiệm thu đầy đủ bằng các tài khoản thực.
