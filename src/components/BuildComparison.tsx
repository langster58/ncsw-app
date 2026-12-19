import React, { useEffect, useState } from "react";
import { View, Text, Pressable } from "react-native";
import { fonts, colors } from "@/ui";
import { endpoint } from "@/lib/builder";
import {
  acousticBase,
  fetchPackageBySku,
  fetchInstallOptions,
  fetchTweeterOptions,
  fetchPackageComponents,
  fetchHeadUnitOptions,
  boxOptionPrice,
  fetchBoxOptions,
  type PackageDetail,
  type Vehicle,
  type ResolvedComponent,
  type InstallOption,
  type TweeterOption,
  type HeadUnitOption,
  type DspRow,
} from "@/lib/packages";
type Build = {
  pkg: PackageDetail;
  parts: ResolvedComponent[];
  option: InstallOption;
  mount?: TweeterOption;
  source: HeadUnitOption;
  box: string[];
  total: number;
  partsPrice: number;
  boxPrice: number;
  sourcePrice: number;
  adapter: string;
};
type Props = {
  current: Build;
  vehicle: Vehicle;
  fit: string;
  reference: string;
  design: number | null;
  dsps: DspRow[];
  prices: Record<string, { price: number }>;
};
type Reading = {
  clean_db: number;
  listening_db: number;
  method: string;
  limiter: string;
};
const money = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD" });
const amp = (r: ResolvedComponent) =>
  ["multichannel_amps", "mono_amps"].includes(r.collection);
function config(b: Build, v: Vehicle, fit: string) {
  return JSON.stringify([
    "v1",
    String(v.vehicle_id),
    fit,
    b.pkg.sku,
    b.source.slug,
    b.pkg.dsp_id || "",
    b.parts
      .filter(amp)
      .map((r) => r.qty + "x" + r.slug)
      .join("+"),
    b.option.slug,
    b.mount?.slug || "",
    ...b.box,
    b.adapter,
    b.parts
      .filter((r) => !amp(r))
      .map((r) => r.qty + "x" + r.slug)
      .join("+"),
  ]);
}
async function standard(p: Props): Promise<Build | null> {
  const { reference, vehicle, current, dsps, prices } = p;
  const pkg = await fetchPackageBySku(reference);
  if (
    !pkg ||
    !p.design ||
    acousticBase(vehicle.installation?.profiles, pkg) !== p.design ||
    acousticBase(vehicle.installation?.profiles, current.pkg) !== p.design ||
    pkg.price_total == null ||
    pkg.install_price == null
  )
    return null;
  const [parts, options, mounts, sources, boxes] = await Promise.all([
    fetchPackageComponents(pkg),
    fetchInstallOptions(reference, vehicle),
    fetchTweeterOptions(vehicle, pkg.tweeter_mount),
    fetchHeadUnitOptions(vehicle, reference),
    fetchBoxOptions(),
  ]);
  const source = sources.find((o) => o.slug === current.source.slug);
  const option = options[0],
    mount = pkg.topology?.startsWith("wideband") ? undefined : mounts[0];
  if (!option || !source || (!pkg.topology?.startsWith("wideband") && !mount))
    return null;
  const dsp = dsps.find((d) => d.slug === pkg.dsp_id);
  const adapter =
    source.kind === "phone"
      ? dsp?.phone_adapters?.find((a) => prices[a]) || ""
      : "";
  const sourcePrice = source.price + (adapter ? prices[adapter].price : 0);
  const defaults = ["material", "finish"].map((k) =>
    option.takesBoxOptions ? boxes.find((b) => b.kind === k) : undefined,
  );
  const boxPrice =
    option.price +
    defaults.reduce((n, o) => n + boxOptionPrice(o, !!option.largeBox), 0);
  return {
    pkg,
    parts,
    option,
    mount,
    source,
    box: defaults.map((x) => String(x?.id || "")),
    total:
      Number(pkg.price_total) +
      Number(pkg.install_price) +
      boxPrice +
      (mount?.price || 0) +
      sourcePrice,
    partsPrice: Number(pkg.price_total),
    boxPrice,
    sourcePrice,
    adapter,
  };
}
function metrics(
  b: Build,
  reading: Reading | null | undefined,
  failed: boolean,
) {
  const price = (r: ResolvedComponent) =>
    b.pkg.price_breakdown?.components?.find(
      (x) => x.collection === r.collection && x.slug === r.slug,
    )?.unit ?? r.row?.price;
  const cost = (rows: ResolvedComponent[]) =>
    rows.some((r) => price(r) == null)
      ? "Not priced"
      : money(rows.reduce((n, r) => n + Number(price(r)) * r.qty, 0));
  const front = b.parts.filter((r) => r.role.startsWith("Front stage")),
    bass = b.parts.filter((r) => r.collection === "subwoofers");
  const specs = (rows: ResolvedComponent[]) =>
    rows
      .map(({ row, qty, slug }) => {
        const title =
          [row?.brand, row?.model].filter(Boolean).join(" ") || slug;
        return [
          qty + " × " + title,
          row?.rms_watts != null ? row.rms_watts + " W RMS each" : "",
          row?.fs_hz != null ? "Fs " + row.fs_hz + " Hz" : "",
          row?.vd_liters != null
            ? (qty * Number(row.vd_liters)).toFixed(2) + " L displacement"
            : "",
        ]
          .filter(Boolean)
          .join(" · ");
      })
      .join("\n") || "—";
  const missing = failed
    ? "Unavailable"
    : reading === undefined
      ? "Checking…"
      : "No verified reading";
  return [
    ["Installed", money(b.total)],
    ["Front drivers", cost(front)],
    ["Bass drivers", cost(bass)],
    ["Amplifiers", cost(b.parts.filter(amp))],
    ["Parts total", money(b.partsPrice)],
    ["Base installation", money(Number(b.pkg.install_price))],
    [
      "Tweeter mounting",
      b.mount ? b.mount.title + " · " + money(b.mount.price) : "Wideband",
    ],
    ["Bass installation", b.option.title + " · " + money(b.boxPrice)],
    ["Source and adapter", b.source.title + " · " + money(b.sourcePrice)],
    ["Front speakers", specs(front)],
    ["Bass speakers", specs(bass)],
    ["Processor", b.pkg.dsp_name || b.pkg.dsp_id || "—"],
    ["Amplifier set", specs(b.parts.filter(amp))],
    [
      "Bass alignment",
      b.pkg.bass_alignment === "true_ib"
        ? "Infinite baffle"
        : b.pkg.bass_alignment || "—",
    ],
    [
      "Clean level",
      reading ? reading.clean_db + " dB · " + reading.method : missing,
    ],
    [
      "Headroom",
      reading
        ? (reading.clean_db - reading.listening_db).toFixed(1) +
          " dB above " +
          reading.listening_db +
          " dB"
        : missing,
    ],
    ["Limiting stage", reading?.limiter || missing],
  ];
}
function useReading(key: string) {
  const [state, set] = useState<{
    key: string;
    reading: Reading | null;
    failed: boolean;
  }>();
  useEffect(() => {
    if (!key) return;
    let active = true;
    const timer = setTimeout(() => {
      fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ configuration: key }),
      })
        .then((r) => {
          if (!r.ok) throw Error();
          return r.json();
        })
        .then((x) => {
          if (active) set({ key, reading: x.measurement, failed: false });
        })
        .catch(() => {
          if (active) set({ key, reading: null, failed: true });
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [key]);
  return state?.key === key ? state : undefined;
}
export function BuildComparison(p: Props) {
  const { current, vehicle, reference, design, fit } = p;
  const [ref, set] = useState<Build | null | undefined>();
  const [expand, toggle] = useState(false);
  const [showCode, show] = useState(false);
  useEffect(() => {
    let active = true;
    set(undefined);
    if (reference)
      standard(p)
        .then((b) => {
          if (active) set(b);
        })
        .catch(() => {
          if (active) set(null);
        });
    return () => {
      active = false;
    };
  }, [reference, current.source.slug, vehicle]);
  const code = config(current, vehicle, fit);
  const a = useReading(code),
    b = useReading(ref ? config(ref, vehicle, fit) : "");
  const rows = metrics(current, a?.reading, !!a?.failed),
    other = ref ? metrics(ref, b?.reading, !!b?.failed) : [];
  const style = {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 21,
    color: colors.ink,
  };
  const delta = ref ? Math.round((current.total - ref.total) * 100) / 100 : 0;
  return (
    <View
      style={{
        backgroundColor: "#f0f5fa",
        padding: 18,
        borderRadius: 16,
        marginVertical: 20,
        gap: 10,
      }}
    >
      <Text
        style={{ ...style, fontSize: 21, lineHeight: 27, fontWeight: "600" }}
      >
        Compare your build
      </Text>
      <Text style={style}>
        {!design
          ? "NCSW has not selected a base system for this acoustic topology yet."
          : !reference
            ? "Reference version " +
              design +
              " does not match this vehicle, source or installation selection."
            : ref === undefined
              ? "Checking reference version " + design + "…"
              : ref === null
                ? "Reference details unavailable."
                : (delta
                    ? money(Math.abs(delta)) +
                      (delta > 0 ? " more" : " less") +
                      " than"
                    : "Same installed price as") +
                  " NCSW version " +
                  design +
                  " with standard equipment and a compatible processor."}
      </Text>
      <View style={{ flexDirection: "row", gap: 10 }}>
        {["Your build", ...(ref ? ["NCSW base system"] : [])].map((t) => (
          <Text key={t} style={{ ...style, flex: 1, fontWeight: "700" }}>
            {t}
          </Text>
        ))}
      </View>
      {rows.map(([k, v], i) =>
        expand || i < 3 || i >= 14 ? (
          <View
            key={k}
            style={{ paddingTop: 7, borderTopWidth: 1, borderColor: "#c9d6e2" }}
          >
            <Text style={{ ...style, color: "#41586d", fontSize: 12 }}>
              {k}
            </Text>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Text style={{ ...style, flex: 1 }}>{v}</Text>
              {ref && <Text style={{ ...style, flex: 1 }}>{other[i][1]}</Text>}
            </View>
          </View>
        ) : null,
      )}
      <Pressable accessibilityRole="button" onPress={() => toggle(!expand)}>
        <Text style={{ ...style, color: "#005591", paddingVertical: 6 }}>
          {expand
            ? "Show summary"
            : "See stage costs, equipment and driver specifications"}
        </Text>
      </Pressable>
      {expand && (
        <>
          <Text style={style}>
            Stage costs are included in the parts total. RMS ratings and
            resonance (Fs) are component specifications. In-car output requires
            measurement. Compare readings only with the same method and
            listening level.
          </Text>
          <Pressable accessibilityRole="button" onPress={() => show(!showCode)}>
            <Text style={{ ...style, color: "#005591" }}>
              Workshop configuration code
            </Text>
          </Pressable>
          {showCode && (
            <Text selectable style={{ ...style, fontSize: 12 }}>
              {code}
            </Text>
          )}
        </>
      )}
    </View>
  );
}
