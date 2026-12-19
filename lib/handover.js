const folder = "2fc192d6-b6f3-5407-b913-6de30a79564c";
const details = {
  equipment: "Equipment & serial numbers",
  fabrication: "Fabrication details",
  wiring: "Wiring & connections",
  tuning: "DSP settings",
  measurements: "Measurements",
  service_history: "Service history",
};
const sections = {
  summary: "Installation summary",
  service: "Installation option",
  photo: "Detail photograph",
  video: "Workshop video",
  ...details,
};
function projection({ e, b, photo, video }) {
  const result = { title: e.title, sections: [] };
  const values = {
    summary: e.summary,
    service: e.install_type?.title,
    photo,
    video,
  };
  for (const [key, label] of Object.entries(sections)) {
    const value = Object.hasOwn(details, key) ? b[key] : values[key];
    if (value && b.customer_sections?.includes(key))
      result.sections.push({
        key,
        label: key === "photo" && e.enhanced ? "Enhanced photograph" : label,
        value,
      });
  }
  return result;
}
module.exports = { folder, details, sections, projection };
