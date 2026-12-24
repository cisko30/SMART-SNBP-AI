// Hasil Resmi Tes Kemampuan Akademik (DKHTKA) SMA/MA Tahun 2026 — SMAS NU Kaplongan (NPSN 20216200)
// Sumber: _0218_2412202681011.pdf (Dicetak dari https://tka.kemendikdasmen.go.id, 24 Desember 2026)
// Skala resmi Kemendikdasmen DKHTKA: 0–1000 (2 desimal). Setiap peserta menempuh 3 Mapel Wajib + 2 Mapel Pilihan.

import type { Jurusan } from "@/lib/data";

export const TKA_DKHTKA_SEED_VERSION = "dkhtka-2026-12-24";

export const DEFAULT_MAPEL_TKA_2026: Record<Jurusan, string[]> = {
  IPA: [
    "Bahasa Indonesia",
    "Matematika",
    "Bahasa Inggris",
    "Matematika Tingkat Lanjut",
    "Fisika",
    "Kimia",
    "Biologi",
    "Ekonomi",
    "Sosiologi",
    "Sejarah",
    "PPKn",
    "Bahasa Inggris Tingkat Lanjut",
    "Bahasa Arab",
  ],
  IPS: [
    "Bahasa Indonesia",
    "Matematika",
    "Bahasa Inggris",
    "Sosiologi",
    "Ekonomi",
    "Geografi",
    "Sejarah",
    "PPKn",
    "Bahasa Inggris Tingkat Lanjut",
    "Matematika Tingkat Lanjut",
    "Biologi",
    "Bahasa Arab",
    "Bahasa Jepang",
    "Projek Kreatif dan Kewirausahaan",
  ],
};

export const DKHTKA_2026_NILAI: Record<string, Record<string, number>> = {
  // 1. PUTRI MAFAZA AZLIFA RAMADHANI
  S044: { "Bahasa Indonesia": 487.71, "Bahasa Inggris": 554.56, Matematika: 466.73, Kimia: 448.62, Biologi: 458.09 },
  // 2. AMIRA TSABITA QOLBI
  S029: { "Bahasa Indonesia": 604.31, "Bahasa Inggris": 658.66, Matematika: 437.98, Kimia: 538.83, Biologi: 499.38 },
  // 3. Alya Andriana Rastiawan
  S027: { "Bahasa Indonesia": 597.34, "Bahasa Inggris": 720.44, Matematika: 500.1, Kimia: 472.03, Biologi: 560.63 },
  // 4. ZACHROH PUTRI RESTIANANTA
  S048: { "Bahasa Indonesia": 536.86, "Bahasa Inggris": 523.31, Matematika: 519.66, Kimia: 396.74, Biologi: 549.95 },
  // 5. Aulia Nur Latifah
  S031: { "Bahasa Indonesia": 454.89, "Bahasa Inggris": 522.98, Matematika: 435.24, Kimia: 439.19, Biologi: 491.11 },
  // 6. FRIDHA ALIYANA PUTRI
  S036: { "Bahasa Indonesia": 577.96, "Bahasa Inggris": 624.47, Matematika: 497.66, "Matematika Tingkat Lanjut": 550.57, Fisika: 498.57 },
  // 7. NENI ISNAENI NOVARINI
  S041: { "Bahasa Indonesia": 586.66, "Bahasa Inggris": 638.48, Matematika: 514.25, Kimia: 506.51, Biologi: 506.12 },
  // 8. KINTAN NURFAUZIYAH -> S082 (KINTAN NURFAUZIYYAH)
  S082: { "Bahasa Indonesia": 486.9, "Bahasa Inggris": 612, Matematika: 526.44, "Bahasa Inggris Tingkat Lanjut": 478.53, Sosiologi: 547.17 },
  // 9. INDAH NOFIANI
  S038: { "Bahasa Indonesia": 526.61, "Bahasa Inggris": 535.7, Matematika: 551.55, "Matematika Tingkat Lanjut": 372.14, Kimia: 529.84 },
  // 10. ZALFA AULIA NUHAA
  S050: { "Bahasa Indonesia": 442.76, "Bahasa Inggris": 582.65, Matematika: 473.84, Fisika: 471.91, PPKn: 478.45 },
  // 11. SASTRA NINGRUM
  S045: { "Bahasa Indonesia": 625.83, "Bahasa Inggris": 587.88, Matematika: 494.24, "Bahasa Inggris Tingkat Lanjut": 397.24, Biologi: 543.89 },
  // 12. syakira aprilliyin
  S046: { "Bahasa Indonesia": 554.84, "Bahasa Inggris": 649.33, Matematika: 537.68, "Bahasa Inggris Tingkat Lanjut": 470.54, Biologi: 486.09 },
  // 13. Nurlissa Suci Indri Lestari -> S043 (NURLISA SUCI INDRI LESTARI)
  S043: { "Bahasa Indonesia": 498.05, "Bahasa Inggris": 590.33, Matematika: 507.53, Kimia: 461.23, Biologi: 527.78 },
  // 14. Dila Aisa
  S035: { "Bahasa Indonesia": 599.17, "Bahasa Inggris": 611.43, Matematika: 616.13, Kimia: 514.45, Biologi: 448.94 },
  // 15. IMELIA TRI ARISTA
  S037: { "Bahasa Indonesia": 532.14, "Bahasa Inggris": 597.77, Matematika: 510.43, Kimia: 515.09, Biologi: 449.47 },
  // 16. DHISA SALSABILLAH
  S034: { "Bahasa Indonesia": 449.3, "Bahasa Inggris": 508.29, Matematika: 426.03, Fisika: 431.09, Biologi: 427.59 },
  // 17. AFIFAH FEBRIYANI -> S026 (AFIFAH FEBRIYANI SA'IDAH)
  S026: { "Bahasa Indonesia": 534.78, "Bahasa Inggris": 566.48, Matematika: 414.72, Kimia: 508.62, Biologi: 508.54 },
  // 18. zahro shofiah
  S049: { "Bahasa Indonesia": 438.73, "Bahasa Inggris": 520.82, Matematika: 486.74, Kimia: 436.18, Biologi: 579.21 },
  // 19. ISSE VANISA
  S039: { "Bahasa Indonesia": 483.83, "Bahasa Inggris": 536.2, Matematika: 506.68, "Matematika Tingkat Lanjut": 384.31, Fisika: 473.18 },
  // 20. NIFTA DIANA
  S042: { "Bahasa Indonesia": 374.67, "Bahasa Inggris": 492.69, Matematika: 331.02, Kimia: 450.43, Biologi: 413.93 },
  // 21. ATTIIN ADELIA PUTRI
  S030: { "Bahasa Indonesia": 445.79, "Bahasa Inggris": 633.19, Matematika: 587.49, "Bahasa Inggris Tingkat Lanjut": 475.05, Biologi: 420.72 },
  // 22. KUNNI IMANIAR ROBBA
  S040: { "Bahasa Indonesia": 622.45, "Bahasa Inggris": 665.45, Matematika: 575.12, "Matematika Tingkat Lanjut": 453.76, Biologi: 559.62 },
  // 23. TASYA ALMIRA AYU RIZKA
  S047: { "Bahasa Indonesia": 575.16, "Bahasa Inggris": 618.53, Matematika: 566.8, "Matematika Tingkat Lanjut": 530.77, Fisika: 465.6 },
  // 24. AMELLIA PUTRI SANJAYA
  S028: { "Bahasa Indonesia": 407.84, "Bahasa Inggris": 492.03, Matematika: 490.41, "Bahasa Inggris Tingkat Lanjut": 415.43, "Bahasa Arab": 594.94 },
  // 25. AGIS ALFIANSAH
  S005: { "Bahasa Indonesia": 395.02, "Bahasa Inggris": 431.71, Matematika: 466.96, "Matematika Tingkat Lanjut": 369.31, Fisika: 429.81 },
  // 26. Hafizh Ihsan Anshori
  S016: { "Bahasa Indonesia": 630.9, "Bahasa Inggris": 645.54, Matematika: 606.9, "Matematika Tingkat Lanjut": 590.02, Fisika: 486.48 },
  // 27. Ramaniya Faisa Jayusman
  S022: { "Bahasa Indonesia": 472.41, "Bahasa Inggris": 571.48, Matematika: 506.83, Kimia: 481.42, Biologi: 573.57 },
  // 28. Agung Sentana
  S006: { "Bahasa Indonesia": 558.61, "Bahasa Inggris": 525.21, Matematika: 544.52, Kimia: 510.01, Biologi: 495.96 },
  // 29. fahri paisha amin
  S011: { "Bahasa Indonesia": 659.69, "Bahasa Inggris": 680.32, Matematika: 600.17, Sosiologi: 623.96, Sejarah: 663.86 },
  // 30. Aep Saepullah Yusup -> S004 (AEP SAEFULLAH YUSUP)
  S004: { "Bahasa Indonesia": 423, "Bahasa Inggris": 469.13, Matematika: 506.96, Biologi: 477.09, PPKn: 432.97 },
  // 31. DIKA KHOERUL ILHAM
  S008: { "Bahasa Indonesia": 440.98, "Bahasa Inggris": 544.43, Matematika: 405.29, Fisika: 390.51, Biologi: 411.55 },
  // 32. SYAHRIL SHABIRIN
  S024: { "Bahasa Indonesia": 491.89, "Bahasa Inggris": 509.07, Matematika: 485.85, Ekonomi: 488.66, Sosiologi: 547.9 },
  // 33. SYATHIR ANNAFI RISWANTO -> S025 (SYATHIR AN NAFI RISWANTO)
  S025: { "Bahasa Indonesia": 525.58, "Bahasa Inggris": 630.31, Matematika: 462.84, "Matematika Tingkat Lanjut": 492.69, Fisika: 553.18 },
  // 34. HAFIIZH AKBAR THABARANI
  S015: { "Bahasa Indonesia": 553.1, "Bahasa Inggris": 558.56, Matematika: 455.76, Ekonomi: 555.04, PPKn: 552.52 },
  // 35. ABIMANYU FALAH SETYAWIJAYA
  S002: { "Bahasa Indonesia": 583.29, "Bahasa Inggris": 551.91, Matematika: 494.29, Biologi: 558.33, Ekonomi: 627.83 },
  // 36. MUHAMAD IQBAL
  S018: { "Bahasa Indonesia": 603.05, "Bahasa Inggris": 630.2, Matematika: 542.52, "Matematika Tingkat Lanjut": 524.56, Fisika: 538.95 },
  // 37. NAUFAL IZZANI
  S020: { "Bahasa Indonesia": 470.25, "Bahasa Inggris": 545.59, Matematika: 442.17, "Matematika Tingkat Lanjut": 406.57, Fisika: 528.95 },
  // 38. FAIRUS NADHIR AMRULLAH
  S012: { "Bahasa Indonesia": 455.57, "Bahasa Inggris": 488.38, Matematika: 514.09, Fisika: 454.09, Biologi: 390.27 },
  // 39. Abimanyu Praditya
  S003: { "Bahasa Indonesia": 499.81, "Bahasa Inggris": 530.31, Matematika: 438.32, Kimia: 481.43, Biologi: 488.56 },
  // 40. Muhammad Fadhlil Aziz
  S019: { "Bahasa Indonesia": 617.91, "Bahasa Inggris": 604.42, Matematika: 586.47, "Matematika Tingkat Lanjut": 413.72, Fisika: 460.71 },
  // 41. SADDAM MALIK ABDILLAH
  S023: { "Bahasa Indonesia": 607.1, "Bahasa Inggris": 661.1, Matematika: 509.99, "Matematika Tingkat Lanjut": 553.01, Fisika: 558.66 },
  // 42. LURY ANGGARA LUGINA MAYLA
  S017: { "Bahasa Indonesia": 468.61, "Bahasa Inggris": 487.06, Matematika: 527.96, Kimia: 525.57, Biologi: 427.45 },
  // 43. FAHMI ALIFA NURIL RIZKI
  S010: { "Bahasa Indonesia": 599.33, "Bahasa Inggris": 626.75, Matematika: 449.61, Biologi: 552.95, Ekonomi: 664.8 },
  // 44. MOHAMMAD ALAMMULYAQIN
  S055: { "Bahasa Indonesia": 509.99, "Bahasa Inggris": 478.45, Matematika: 531.53, "Matematika Tingkat Lanjut": 424.65, Kimia: 449.62 },
  // 45. dava nuril fadillah
  S007: { "Bahasa Indonesia": 681.51, "Bahasa Inggris": 706.11, Matematika: 552.66, Kimia: 439.48, Biologi: 486.95 },
  // 46. Rajendra Maulana
  S021: { "Bahasa Indonesia": 666.34, "Bahasa Inggris": 739.62, Matematika: 572.7, Kimia: 513.27, Biologi: 730.98 },
  // 47. Fakhri Ali
  S013: { "Bahasa Indonesia": 552.39, "Bahasa Inggris": 631.52, Matematika: 435.29, "Matematika Tingkat Lanjut": 499.35, Ekonomi: 508.39 },
  // 48. Abil Habiburahman Alkahfi
  S001: { "Bahasa Indonesia": 477.88, "Bahasa Inggris": 618.64, Matematika: 442.99, "Matematika Tingkat Lanjut": 509.12, Fisika: 496.8 },
  // 49. RANIA TEZERA
  S085: { "Bahasa Indonesia": 407.04, "Bahasa Inggris": 426.18, Matematika: 392.01, Sosiologi: 463.27, PPKn: 573.67 },
  // 50. HAEND ZAHRA SALSABILAH
  S079: { "Bahasa Indonesia": 367.27, "Bahasa Inggris": 520.4, Matematika: 413.36, Ekonomi: 439.25, Sosiologi: 406.44 },
  // 51. Sri Rizqiyanti Hauro'a
  S086: { "Bahasa Indonesia": 479.11, "Bahasa Inggris": 531.86, Matematika: 460.92, Ekonomi: 501.71, Sosiologi: 460.34 },
  // 52. Nisrohatut Toyibah
  S074: { "Bahasa Indonesia": 538.87, "Bahasa Inggris": 675.05, Matematika: 582.91, Sosiologi: 618.09, Geografi: 558.22 },
  // 53. RAIHAN AKBAR
  S057: { "Bahasa Indonesia": 427.29, "Bahasa Inggris": 465.1, Matematika: 576.82, Sosiologi: 487.74, PPKn: 505.07 },
  // 54. INA RIHANA FADILLAH
  S080: { "Bahasa Indonesia": 541.38, "Bahasa Inggris": 543.53, Matematika: 531.49, Sosiologi: 621.53, "Bahasa Arab": 614.64 },
  // 55. MOCHAMMAD FAUZAN HAFIZI
  S054: { "Bahasa Indonesia": 576.31, "Bahasa Inggris": 590.49, Matematika: 507.69, Ekonomi: 490.56, Sosiologi: 504.87 },
  // 56. MUHAMAD AL FARIZY
  S066: { "Bahasa Indonesia": 528.94, "Bahasa Inggris": 548.66, Matematika: 510.02, Sosiologi: 593.52, PPKn: 596.06 },
  // 57. FARRAS NABIL
  S064: { "Bahasa Indonesia": 373.53, "Bahasa Inggris": 531.6, Matematika: 431.24, Sosiologi: 374.02, "Projek Kreatif dan Kewirausahaan": 424.82 },
  // 58. RAYHAN ANGGARA PUTRA
  S090: { "Bahasa Indonesia": 530.57, "Bahasa Inggris": 527.58, Matematika: 459.67, Sosiologi: 509.41, PPKn: 532.49 },
  // 59. GAGAH PRASETYO
  S065: { "Bahasa Indonesia": 504.99, "Bahasa Inggris": 461.03, Matematika: 462.57, Sosiologi: 558.75, PPKn: 605.41 },
  // 60. Ilmira Hasri Afifah
  S072: { "Bahasa Indonesia": 644.07, "Bahasa Inggris": 658.82, Matematika: 494.14, Ekonomi: 639.04, Sosiologi: 593.32 },
  // 61. Abidzar Al Ghifari
  S051: { "Bahasa Indonesia": 591.44, "Bahasa Inggris": 631.11, Matematika: 607.2, Sosiologi: 600.52, PPKn: 667 },
  // 62. AFIFA SYAHIRA
  S069: { "Bahasa Indonesia": 566.36, "Bahasa Inggris": 678.54, Matematika: 552.49, "Bahasa Inggris Tingkat Lanjut": 481.12, Ekonomi: 607.05 },
  // 63. RAIHAN RIZKI RAMADHAN
  S068: { "Bahasa Indonesia": 451.61, "Bahasa Inggris": 411.7, Matematika: 607.99, Geografi: 626.96, "Bahasa Jepang": 564.45 },
  // 64. AHMAD AINUL YAQIN ZULKIFAR WINAKA -> S058 (AHMAD AINUL YAQIN ZULFIKAR WINAKA)
  S058: { "Bahasa Indonesia": 603.71, "Bahasa Inggris": 562.86, Matematika: 431.2, Biologi: 561.82, Sosiologi: 496.21 },
  // 65. MUHAMMAD ABDUL GHANI
  S067: { "Bahasa Indonesia": 507.75, "Bahasa Inggris": 472.55, Matematika: 417.57, Sosiologi: 497.31, PPKn: 457.59 },
  // 66. AHMAD FAUZI
  S059: { "Bahasa Indonesia": 689.91, "Bahasa Inggris": 730.19, Matematika: 561.36, Ekonomi: 677.59, Sosiologi: 669.19 },
  // 67. INDAH QUROTUL AINIKA -> S091 (INDAH QUROTUL ANIKA)
  S091: { "Bahasa Indonesia": 526.1, "Bahasa Inggris": 591.03, Matematika: 324.44, Ekonomi: 559.68, Sosiologi: 613.21 },
  // 68. Arfanullah Falah Al Fataeni
  S060: { "Bahasa Indonesia": 434.55, "Bahasa Inggris": 489.1, Matematika: 395.64, Ekonomi: 402.51, Geografi: 493.5 },
  // 69. AULIA SYIFANA ROSLIANI
  S070: { "Bahasa Indonesia": 553.67, "Bahasa Inggris": 633.93, Matematika: 461.48, "Bahasa Inggris Tingkat Lanjut": 514.01, Sosiologi: 552.66 },
  // 70. MUHAMMAD RAFIE AL KOSIM
  S056: { "Bahasa Indonesia": 435.4, "Bahasa Inggris": 451.54, Matematika: 498.1, "Matematika Tingkat Lanjut": 509.84, "Bahasa Inggris Tingkat Lanjut": 345.67 },
  // 71. AYU NURHALIZA
  S075: { "Bahasa Indonesia": 419.92, "Bahasa Inggris": 514.5, Matematika: 431.41, Sosiologi: 525.72, Sejarah: 426.35 },
  // 72. dimas arian hadi putra
  S061: { "Bahasa Indonesia": 454.04, "Bahasa Inggris": 510.88, Matematika: 429.93, Ekonomi: 464.72, Geografi: 497.77 },
  // 73. Fajar Ilham Nasution
  S063: { "Bahasa Indonesia": 477.84, "Bahasa Inggris": 500.91, Matematika: 502.31, Ekonomi: 511.21, Sosiologi: 486.07 },
  // 74. ZITA AIZAN JUNI
  S088: { "Bahasa Indonesia": 523.15, "Bahasa Inggris": 573.88, Matematika: 555.05, Sosiologi: 542.97, Geografi: 640.71 },
};
