/**
 * 科目定義・サイト共通設定
 * scripts/build_manifest.py と同じ科目ID（materials/ 配下のディレクトリ名）を使用します。
 */
window.SITE_CONFIG = {
  siteTitle: "Axiom",
  siteSubtitle: "数学・情報 授業資料ポータル",
  siteFullTitle: "Axiom — 数学・情報 授業資料ポータル",
  subjects: [
    {
      id: "math-j1",
      name: "中1数学",
      shortName: "中1",
      category: "中学数学",
      accent: "#0284c7",
      accentSoft: "rgba(2, 132, 199, 0.12)",
      symbol: "中1",
      description: "正負の数、文字と式、方程式、比例と反比例、平面・空間図形、データの活用の授業資料を掲載します。"
    },
    {
      id: "math-j2",
      name: "中2数学",
      shortName: "中2",
      category: "中学数学",
      accent: "#0ea5e9",
      accentSoft: "rgba(14, 165, 233, 0.13)",
      symbol: "中2",
      description: "式の計算、連立方程式、一次関数、図形の証明、確率、データの比較の授業資料を掲載します。"
    },
    {
      id: "math-j3",
      name: "中3数学",
      shortName: "中3",
      category: "中学数学",
      accent: "#0369a1",
      accentSoft: "rgba(3, 105, 161, 0.12)",
      symbol: "中3",
      description: "多項式、平方根、二次方程式、関数、相似、円、三平方の定理、標本調査の授業資料を掲載します。"
    },
    {
      id: "math-1",
      name: "数学Ⅰ",
      shortName: "数Ⅰ",
      category: "高校数学",
      accent: "#2563eb",
      accentSoft: "rgba(37, 99, 235, 0.12)",
      symbol: "Ⅰ",
      description: "数と式、集合と命題、二次関数、図形と計量、データの分析の授業プリント・スライド・GeoGebra教材を掲載します。"
    },
    {
      id: "math-a",
      name: "数学A",
      shortName: "数A",
      category: "高校数学",
      accent: "#0d9488",
      accentSoft: "rgba(13, 148, 136, 0.12)",
      symbol: "A",
      description: "場合の数と確率、図形の性質、数学と人間の活動の授業資料・スライド・作図教材を掲載します。"
    },
    {
      id: "math-2",
      name: "数学Ⅱ",
      shortName: "数Ⅱ",
      category: "高校数学",
      accent: "#4f46e5",
      accentSoft: "rgba(79, 70, 229, 0.12)",
      symbol: "Ⅱ",
      description: "いろいろな式、図形と方程式、三角関数、指数・対数関数、微分・積分の資料とグラフ教材を掲載します。"
    },
    {
      id: "math-b",
      name: "数学B",
      shortName: "数B",
      category: "高校数学",
      accent: "#0891b2",
      accentSoft: "rgba(8, 145, 178, 0.12)",
      symbol: "B",
      description: "数列、統計的な推測、数学と社会生活の授業資料・統計データ・シミュレーションを掲載します。"
    },
    {
      id: "math-3",
      name: "数学Ⅲ",
      shortName: "数Ⅲ",
      category: "高校数学",
      accent: "#7c3aed",
      accentSoft: "rgba(124, 58, 237, 0.12)",
      symbol: "Ⅲ",
      description: "極限、微分法、積分法の講義プリント・スライド・可視化教材を掲載します。"
    },
    {
      id: "math-c",
      name: "数学C",
      shortName: "数C",
      category: "高校数学",
      accent: "#db2777",
      accentSoft: "rgba(219, 39, 119, 0.12)",
      symbol: "C",
      description: "ベクトル、平面上の曲線と複素数平面、数学的な表現の工夫の資料と3D/図形教材を掲載します。"
    },
    {
      id: "calc",
      name: "計算問題集",
      shortName: "計算",
      category: "演習",
      accent: "#d97706",
      accentSoft: "rgba(217, 119, 6, 0.13)",
      symbol: "∑",
      description: "中学・高校の基礎計算から入試標準レベルまでの反復演習プリント・小テスト・解答解説集をまとめています。"
    },
    {
      id: "info-1",
      name: "情報Ⅰ",
      shortName: "情報Ⅰ",
      category: "情報",
      accent: "#059669",
      accentSoft: "rgba(5, 150, 105, 0.12)",
      symbol: "01",
      description: "情報社会、デザイン、プログラミング、ネットワークとデータ活用のスライド・実習データ・シミュレーションを掲載します。"
    }
  ],
  fileTypes: {
    pdf: { label: "PDF", badgeClass: "badge-pdf" },
    slide: { label: "スライド (PPT)", badgeClass: "badge-slide" },
    geogebra: { label: "GeoGebra", badgeClass: "badge-geogebra" },
    simulation: { label: "シミュレーション", badgeClass: "badge-simulation" },
    doc: { label: "プリント・文書", badgeClass: "badge-doc" },
    sheet: { label: "表計算・データ", badgeClass: "badge-sheet" },
    image: { label: "画像", badgeClass: "badge-image" },
    code: { label: "プログラム", badgeClass: "badge-code" },
    archive: { label: "圧縮ファイル", badgeClass: "badge-archive" },
    link: { label: "外部リンク", badgeClass: "badge-link" },
    other: { label: "その他", badgeClass: "badge-other" }
  }
};
