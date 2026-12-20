// Calendar feature module:
// - Owns FullCalendar creation/configuration.
// - Router calls `renderSpaCalendar()` when the Calendar page is selected.
import { STAFFS } from "./constants.js";

let slotMinutes = 15;

function enableZoom(calendar) {
  const el = document.querySelector(".fc");

  if (!el) {
    return;
  }

  el.addEventListener("wheel", function (e) {
    if (!e.ctrlKey) return;
    e.preventDefault();

    if (e.deltaY < 0) {
      slotMinutes = Math.max(5, slotMinutes - 5);
    } else {
      slotMinutes = Math.min(60, slotMinutes + 5);
    }

    const duration = "00:" + String(slotMinutes).padStart(2, "0") + ":00";
    calendar.setOption("slotDuration", duration);
    calendar.setOption("snapDuration", duration);
  });
}

function observeResize(calendarInstance) {
  const main = document.querySelector(".main");

  if (!main) {
    return;
  }

  const observer = new ResizeObserver(function () {
    if (calendarInstance) {
      calendarInstance.updateSize();
    }
  });

  observer.observe(main);
}

function newEvent(info, calendar) {
  if (!info.resource) return;

  const title = prompt(
    "New booking\n" +
      info.start.toLocaleTimeString() +
      " - " +
      info.end.toLocaleTimeString() +
      " for " +
      info.resource.title
  );

  if (!title) return;

  calendar.addEvent({
    title: title,
    start: info.start,
    end: info.end,
    resourceId: info.resource.id
  });

  calendar.unselect();
}

export function renderSpaCalendar() {
  const calendarEl = document.getElementById("calendar");

  if (!calendarEl) {
    return;
  }

  const calendar = new window.FullCalendar.Calendar(calendarEl, {
    schedulerLicenseKey: "CC-Attribution-NonCommercial-NoDerivatives",
    initialView: "resourceTimeGridDay",
    headerToolbar: {
      left: "prev,next today",
      center: "title",
      right: "resourceTimeGridDay,resourceTimeGridWeek,dayGridMonth"
    },
    resources: STAFFS,
    views: {
      resourceTimeGridDay: {
        type: "resourceTimeGrid"
      }
    },
    initialDate: "2023-01-12",
    navLinks: true,
    slotDuration: "00:15:00",
    slotLabelInterval: "00:60:00",
    snapDuration: "00:15:00",
    scrollTime: new Date().toTimeString().slice(0, 8),
    nowIndicator: true,
    businessHours: false,
    expandRows: true,
    selectAllow: function (selectInfo) {
      const resourceId = selectInfo.resource.id;
      const startHour = selectInfo.start.getHours();
      const endHour = selectInfo.end.getHours();

      const rules = {
        "1": { min: 9, max: 17 },
        "2": { min: 12, max: 20 },
        "3": { min: 10, max: 15 }
      };

      const rule = rules[resourceId];
      if (!rule) return false;

      return startHour >= rule.min && endHour <= rule.max;
    },
    eventAllow: function (dropInfo) {
      const start = dropInfo.start.getHours();
      const end = dropInfo.end.getHours();
      return start >= 10 && end <= 19;
    },
    allDaySlot: false,
    selectable: true,
    selectMirror: false,
    select: function (info) {
      newEvent(info, calendar);
    },
    datesSet: function (info) {
      localStorage.setItem("scrollTime", info.view.calendar.getOption("scrollTime"));
    },
    eventDragStart: function () {
      const scroller = document.querySelector(".fc-scroller");
      if (!scroller) return;

      document.addEventListener("mousemove", function (e) {
        const rect = scroller.getBoundingClientRect();

        if (e.clientY > rect.bottom - 50) {
          scroller.scrollTop += 20;
        }

        if (e.clientY < rect.top + 50) {
          scroller.scrollTop -= 20;
        }
      });
    },
    eventClick: function (arg) {
      if (!arg.event.id) {
        newEvent(arg, calendar);
      } else if (confirm("Are you sure you want to delete this event?")) {
        arg.event.remove();
      }
    },
    editable: true,
    dayMaxEvents: true,
    stickyHeaderDates: true,
    events: [
      {
        id: "1",
        title: "Massage",
        start: "2023-01-12T10:30:00",
        end: "2023-01-12T12:30:00",
        resourceId: "1"
      },
      {
        id: "2",
        title: "Lunch",
        start: "2023-01-12T11:30:00",
        resourceId: "1"
      },
      {
        start: "2023-01-12T00:00:00",
        end: "2023-01-12T09:00:00",
        display: "background",
        resourceId: "1"
      },
      {
        start: "2023-01-12T17:00:00",
        end: "2023-01-12T24:00:00",
        display: "background",
        resourceId: "1"
      },
      {
        start: "2023-01-12T00:00:00",
        end: "2023-01-12T12:00:00",
        display: "background",
        resourceId: "2"
      },
      {
        start: "2023-01-12T20:00:00",
        end: "2023-01-12T24:00:00",
        display: "background",
        resourceId: "2"
      }
    ]
  });

  calendar.render();

  setTimeout(function () {
    calendar.updateSize();
  }, 300);

  observeResize(calendar);
  enableZoom(calendar);
}
