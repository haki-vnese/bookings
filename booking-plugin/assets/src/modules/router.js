// Routing module:
// - Controls which page renders inside `#page-content`.
// - Delegates page UIs to feature modules:
//   - calendar -> `renderSpaCalendar`
//   - category -> `renderCategoryPage`
import { renderCategoryPage } from "./category.js";
import { renderCompanyPage } from "./company.js";
import { renderSalonPage } from "./salon.js";
import { renderStaffPage } from "./staff.js";
import { renderSpaCalendar } from "./calendar.js";
import { renderServicePage } from "./service.js";
import { renderUserPage } from "./user.js";

/*
  * Map page nội bộ -> URL thực tế để đồng bộ với URL khi pushState và popstate.
  * Mục tiêu: khi refresh Ctrl + F5, app vẫn đọc lại đúng tab 
*/
const PAGE_TO_PATH = {
  calendar: "/spa-admin/calendar",
  company: "/spa-admin/company",
  salon: "/spa-admin/salon",
  staff: "/spa-admin/staff",
  user: "/spa-admin/users",
  service: "/spa-admin/service",
  category: "/spa-admin/category",
};

/*
  * Chuyển pathname hiện tại sang page key nội bộ
  * Ví dụ: /spa-admin/service/category -> category
  * Dùng lúc app khởi động và khi user bấm Back/Forward
*/
function pathToPage(pathname) {
  // Chuẩn hóa pathname bằng cách bỏ trailing slash nếu có, trừ trường hợp root "/".
  const normalizedPath = pathname !== "/" ? pathname.replace(/\/+$/, "") : pathname;

  if (normalizedPath === "/spa-admin") {
    return "calendar";
  }

  for (const page in PAGE_TO_PATH) {
    const mappedPath = PAGE_TO_PATH[page].replace(/\/+$/, "");
    if (mappedPath === normalizedPath) {
      return page;
    }
  }

  return "calendar";
}

/*
  * Chuyển page key nội bộ sang pathname thực tế
  * Ví dụ: category -> /spa-admin/category
*/
function pageToPath(page) {
  return PAGE_TO_PATH[page] || "/spa-admin";
}

/**
 * Khởi tạo router client-side cho admin SPA.
 *
 * Input:
 * - appContext: object từ `/api/me`, dùng để guard page theo permission.
 *
 * Output:
 * - Không return.
 *
 * Side effects:
 * - Bind click menu, popstate browser, và render page đầu tiên theo URL hiện tại.
 */
export function initRouter(appContext = {}) {
  const content = document.getElementById("page-content");
  const calendarLoaded = false;
  // Lưu page hiện tại để đồng bộ trạng thái active của menu.
  let activePage = "";

  if (!content) {
    return;
  }

  /**
   * Kiểm tra frontend có nên cho render page này không.
   *
   * Input:
   * - page: page key nội bộ.
   *
   * Output:
   * - Boolean theo permissions từ `/api/me`.
   */
  function canViewPage(page) {
    const permissions = appContext.permissions || {};
    if (page === "company") return Boolean(permissions.canManageCompanies);
    if (page === "salon") return Boolean(permissions.canManageSalons);
    if (page === "staff") return Boolean(permissions.canManageStaff);
    if (page === "user") return Boolean(permissions.canManageUsers);
    return Boolean(permissions.canUseAdmin);
  }

  /**
   * Tìm page đầu tiên actor được phép xem để fallback khi URL bị cấm.
   *
   * Input:
   * - Không nhận tham số; dùng appContext trong closure.
   *
   * Output:
   * - Page key hợp lệ, mặc định `calendar`.
   */
  function firstAllowedPage() {
    return ["calendar", "staff", "user", "salon", "company", "category"].find(canViewPage) || "calendar";
  }

  function loadCalendar() {
    if (calendarLoaded) return;

    content.innerHTML = '<div id="calendar"></div>';

    setTimeout(function () {
      const el = document.getElementById("calendar");

      if (window.FullCalendar) {
        renderSpaCalendar();
      } else if (el) {
        el.innerHTML = "Calendar not loaded";
        console.error("FullCalendar not found");
      }
    }, 10);
  }

  /*
    * Render page + đồng bộ URL
    * - skipPushState: true dùng cho lần init và popstate để tránh loop history

  */

  function loadPage(page, options = {}) { // options: { replaceState: boolean }
    const { skipPushState = false } = options;
    if (!canViewPage(page)) {
      page = firstAllowedPage();
      if (!canViewPage(page)) {
        content.innerHTML = "<p class='admin-page-error' style='display:block'>You do not have permission to access admin pages.</p>";
        return;
      }
    }

    // NEW: đồng bộ URL mỗi khi đổi tab/menu
    if (!skipPushState) {
      const path = pageToPath(page).replace(/\/+$/, "");
      const currentPath = window.location.pathname !== "/" ? window.location.pathname.replace(/\/+$/, "") : "/";

      if (currentPath !== path) { // tránh pushState nếu đã ở đúng URL
        history.pushState({ page }, "", path);
      }
    }
    // Điều hướng theo data-page từ menu/submenu.
    if (page === "calendar") {
      loadCalendar();
    }

    if (page === "staff") {
      renderStaffPage(content, appContext);
    }

    if (page === "user") {
      renderUserPage(content, appContext);
    }

    if (page === "service") {
      renderServicePage(content, appContext);
    }

    if (page === "category") {
      renderCategoryPage(content, appContext);
    }
    if (page === "company") {
      renderCompanyPage(content);
    }
    if (page === "salon") {
      renderSalonPage(content);
    }
	
	if (page === "customer") {
      content.innerHTML = "<h2>Customers</h2>";
    }
	if (page === "setting") {
      content.innerHTML = "<h2>Setting</h2>";
    }
    activePage = page;
    setActiveMenu(page);
  }

  function setActiveMenu(page) {
    // Reset active toàn bộ item trước khi set active mới.
    document.querySelectorAll(".menu-item").forEach(function (menuItem) {
      menuItem.classList.remove("active");
    });

    // Reset highlight trạng thái "group có con đang active".
    document.querySelectorAll(".menu-group").forEach(function (menuGroup) {
      menuGroup.classList.remove("has-active-child");
    });

    // Chỉ item lá (data-page) mới nhận class active.
    const activeLeaf = document.querySelector('.menu-item[data-page="' + page + '"]');
    if (activeLeaf) {
      activeLeaf.classList.add("active");

      // Nếu item active nằm trong menu-group thì highlight luôn menu cha.
      const parentGroup = activeLeaf.closest(".menu-group");
      if (parentGroup) {
        parentGroup.classList.add("has-active-child");
      }
    }
  }

  // Bind click cho item điều hướng trang.
  document.querySelectorAll(".menu-item[data-page]").forEach(function (item) {
    item.addEventListener("click", function () {
      const page = item.dataset.page;
      loadPage(page);
    });
  });

  // Bind click cho item cha để đóng/mở submenu.
  document.querySelectorAll(".menu-item[data-toggle]").forEach(function (item) {
    item.addEventListener("click", function () {
      const groupName = item.dataset.toggle;
      const group = document.querySelector('.menu-group[data-group="' + groupName + '"]');
      if (!group) {
        return;
      }

      group.classList.toggle("menu-group-open");

      // Trường hợp chưa có page active nào, mở group thì mặc định vào trang service.
      if (group.classList.contains("menu-group-open") && !activePage) {
        loadPage("service");
      }
    });
  });


  /**
   * NEW: hỗ trợ browser back/forward.
   * Khi URL đổi do history navigation, render lại đúng page theo pathname.
   */
  window.addEventListener("popstate", function () {
    const page = pathToPage(window.location.pathname);
    loadPage(page, { skipPushState: true });
  });

  /*
    * NEW: lần load đầu tiên đọc pathname hiện tại
    * Nhờ vậy Ctrl + F5 ở /spa-admin/service/category sẽ vẫn vào đúng tab Category thay vì mặc định Calendar.
     * Đồng thời lắng nghe sự kiện popstate để xử lý khi user bấm Back/Forward.
  */

  const initialPage = pathToPage(window.location.pathname);
  loadPage(initialPage, { skipPushState: true });
}
