"use client";
import { useEffect } from "react";
import { motion } from "framer-motion";
import { addFiles, findMusic } from "@/lib/library/actions";
import { folderMode, type FolderMode } from "@/lib/library/fs";
import { setLamp } from "@/lib/theme/light";
import { faCount } from "@/lib/text";
import { useLibrary } from "@/stores/library";

const HOW: Record<FolderMode, string> = {
  handle:
    "پوشهٔ موسیقی‌ات را یک بار نشان بده. نِوا همهٔ آهنگ‌های داخلش را پیدا می‌کند و از این به بعد آهنگ‌های تازه را خودش می‌آورد.",
  directory:
    "پوشهٔ موسیقی‌ات را نشان بده. نِوا همهٔ آهنگ‌های داخلش را پیدا می‌کند و در همین مرورگر نگه می‌دارد.",
  files: "آهنگ‌هایت را انتخاب کن. نِوا آن‌ها را در همین مرورگر نگه می‌دارد.",
};

export default function Welcome() {
  const published = useLibrary((s) => s.site.size);
  const mode = folderMode();

  useEffect(() => setLamp(0.62, 0.44), []);

  return (
    <motion.section
      className="welcome"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.25 } }}
      transition={{ duration: 0.8 }}
    >
      <p className="wordmark">نِوا</p>
      <div className="welcome-copy">
        <h1>موسیقی همین دستگاه را پخش کن</h1>
        <p>{HOW[mode]} هیچ فایلی از دستگاهت بیرون نمی‌رود.</p>
      </div>
      <button type="button" className="btn btn-accent welcome-find" onClick={() => void findMusic()}>
        پیدا کردن آهنگ‌ها
      </button>
      <div className="welcome-more">
        {mode !== "files" && (
          <button type="button" className="link" onClick={() => void addFiles()}>
            انتخاب چند فایل
          </button>
        )}
        {published > 0 && (
          <button type="button" className="link" onClick={() => useLibrary.setState({ collection: "site" })}>
            {faCount(published)} آهنگ منتشرشده در نِوا
          </button>
        )}
      </div>
    </motion.section>
  );
}
