// Layout module:
// - Renders the persistent shell (sidebar + main container).
// - Dynamic page content is injected later into `#page-content` by the router.
function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/**
 * Render shell chính của admin app.
 *
 * Input:
 * - appContext: object từ `/api/me`, đặc biệt là `permissions`.
 *
 * Output:
 * - Không return; ghi HTML vào `#spa-root`.
 *
 * Side effects:
 * - Ẩn các menu item actor không có quyền xem.
 */
export function renderLayout(appContext = {}) {
  const root = document.getElementById("spa-root");

  if (!root) {
    return;
  }

  const actorName = escapeHtml(appContext.user?.fullName || appContext.user?.email || "Admin");
  const actorRole = escapeHtml(String(appContext.effectiveRole || "admin").replace(/_/g, " "));

  // Sidebar dùng cấu trúc menu-group để gom "Services" (menu cha)
  // và các trang con như "Services", "Categories" (submenu item).
  root.innerHTML = '\
    <div class="layout">\
      <div class="sidebar">\
        <div class="sitename">\
          <div class="logo"><img src="https://v-spa.ca/wp-content/uploads/2026/04/Logoss-100x100-1.png" width="40px" /></div>\
        </div>\
        <div class="menu">\
          <div class="menu-item" data-page="calendar">\
            <div class="icon"><i class="fa-regular fa-calendar-days"></i></div>\
            <div class="text">Calendar</div>\
          </div>\
          <div class="menu-item" data-page="company">\
            <div class="icon"><i class="fa-solid fa-building"></i></div>\
            <div class="text">Companies</div>\
          </div>\
          <div class="menu-item" data-page="salon">\
            <div class="icon"><i class="fa-solid fa-store"></i></div>\
            <div class="text">Salons</div>\
          </div>\
          <div class="menu-item" data-page="staff">\
            <div class="icon"><i class="fa-solid fa-users"></i></div>\
            <div class="text">Staff</div>\
          </div>\
          <div class="menu-item" data-page="user">\
            <div class="icon"><i class="fa-solid fa-user-shield"></i></div>\
            <div class="text">Users</div>\
          </div>\
          <div class="menu-group menu-group-open" data-group="services">\
            <!-- Nút menu cha: chỉ dùng để expand/collapse submenu -->\
            <div class="menu-item has-children" data-toggle="services">\
              <div class="icon"><i class="fa-solid fa-bell-concierge"></i></div>\
              <div class="text">Services</div>\
              <div class="group-arrow"><i class="fa-solid fa-chevron-down"></i></div>\
            </div>\
            <!-- Submenu: các item thật sự điều hướng trang qua data-page -->\
            <div class="submenu">\
              <div class="menu-item submenu-item" data-page="service">\
                <div class="icon"><i class="fa-solid fa-list"></i></div>\
                <div class="text">Services</div>\
              </div>\
              <div class="menu-item submenu-item" data-page="category">\
                <div class="icon"><i class="fa-solid fa-tags"></i></div>\
                <div class="text">Categories</div>\
              </div>\
            </div>\
          </div>\
          <div class="menu-item" data-page="customer">\
            <div class="icon"><i class="fa-solid fa-headset"></i></div>\
            <div class="text">Customers</div>\
          </div>\
          <div class="menu-item" data-page="setting">\
            <div class="icon"><i class="fa-solid fa-gear"></i></div>\
            <div class="text">Settings</div>\
          </div>\
        </div>\
        <div class="sidebar-session">\
          <div class="session-avatar"><i class="fa-solid fa-user"></i></div>\
          <div class="session-details">\
            <div class="session-name">' + actorName + '</div>\
            <div class="session-role">' + actorRole + '</div>\
          </div>\
          <button class="session-logout" type="button" data-action="spa-logout" title="Sign out" aria-label="Sign out">\
            <i class="fa-solid fa-arrow-right-from-bracket"></i>\
          </button>\
        </div>\
      </div>\
      <div class="main">\
        <h2>Spa Booking System</h2>\
        <div id="page-content"></div>\
      </div>\
    </div>\
  ';

  const permissions = appContext.permissions || {};
  /**
   * Xóa menu item theo page key.
   *
   * Input:
   * - page: key của page, ví dụ `company`, `salon`, `staff`.
   *
   * Output:
   * - Không return; remove DOM nodes matching `data-page`.
   */
  const removePage = function (page) {
    root.querySelectorAll('[data-page="' + page + '"]').forEach(function (item) {
      item.remove();
    });
  };

  if (!permissions.canManageCompanies) removePage("company");
  if (!permissions.canManageSalons) removePage("salon");
  if (!permissions.canManageStaff) removePage("staff");
  if (!permissions.canManageUsers) removePage("user");

  if (!permissions.canUseAdmin) {
    // User/staff đăng nhập hợp lệ nhưng không có quyền admin sẽ không thấy sidebar.
    root.querySelector(".menu")?.remove();
  }
}
