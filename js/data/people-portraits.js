(function installPeoplePortraits(global) {
  "use strict";

  const portraits = {
    "georg_bull": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Georg_Bull_OB.F15053b.jpg",
      "credit": "Ukjent fotograf / Oslo Museum (OB.F15053b)",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/",
      "modification": "Størrelsestilpasset og konvertert til WebP."
    },
    "ninger_lise_rypdal": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:ABBA_Waterloo_-_Christiania_Teater_Oslo_-_Inger_Lise_Rypdal_(4).jpg",
      "credit": "Ssu",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/",
      "modification": "Størrelsestilpasset og konvertert til WebP."
    },
    "heinrich_ernst_schirmer": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Knud_Bergslien_-_Heinrich_Ernst_Schirmer_-_Norsk_portrettarkiv_-_Riksantikvaren_-_S000179_(cropped).jpg",
      "credit": "Knud Bergslien / Riksantikvaren (S000179)",
      "license": "Public domain",
      "licenseUrl": "https://commons.wikimedia.org/wiki/Commons:Public_domain",
      "modification": "Størrelsestilpasset arkivutsnitt og konvertert til WebP.",
      "assetKind": "illustration"
    },
    "leonor_teles": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:MKr25818_Leonor_Teles_and_Jo%C3%A3o_Canijo_(Mal_(Mal_Viver%2C_Berlinale_2023).jpg",
      "credit": "Martin Kraft (photo.martinkraft.com)",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "modification": "Beskåret rundt Leonor Teles og konvertert til WebP."
    },
    "iver_elieson_glads_molle": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Portrett_av_Iver_Elieson_-_Oslo_Museum_-_OB.00124.jpg",
      "credit": "Ukjent kunstner / Oslo Museum (OB.00124)",
      "license": "CC0",
      "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/",
      "modification": "Størrelsestilpasset uten oppskalering og konvertert til WebP.",
      "assetKind": "illustration"
    },
    "kari_diesen": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Kari-Diesen-OB.F13362.jpg",
      "credit": "Ukjent fotograf / Oslo Museum (OB.F13362)",
      "license": "CC BY-SA 3.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0",
      "modification": "Størrelsestilpasset uten oppskalering og konvertert til WebP."
    },
    "miksa_roth": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:R%C3%B3th_Miksa.jpg",
      "credit": "Aladár Székely",
      "license": "Public domain",
      "licenseUrl": "https://commons.wikimedia.org/wiki/Commons:Public_domain",
      "modification": "Konvertert til WebP uten oppskalering."
    },
    "arpad_szenes": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:%C3%81rp%C3%A1d_Szenes_Busto_na_Esta%C3%A7%C3%A3o_do_Metro_do_Rato_01.jpg",
      "credit": "GualdimG (foto av bysten i Rato)",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "modification": "Størrelsestilpasset uten oppskalering og konvertert til WebP.",
      "assetKind": "illustration"
    },
    "karl_xii": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Copy_Charles_XII_-_Nationalmuseum_-_17886.png",
      "credit": "Hyacinthe Rigauds verksted / Nationalmuseum (NM 883)",
      "license": "Public domain",
      "licenseUrl": "https://creativecommons.org/publicdomain/mark/1.0/",
      "modification": "Størrelsestilpasset uten oppskalering og konvertert til WebP.",
      "assetKind": "illustration"
    },
    "ulrik_frederik_gyldenlove": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Frans_van_Mieris_(I)_-_Portr%C3%A6t_af_grev_Ulrik_Frederik_Gyldenl%C3%B8ve_(1638-1704)%2C_1662%2C_KMSsp565.jpg",
      "credit": "Frans van Mieris den eldre / Statens Museum for Kunst (KMSsp565)",
      "license": "Public domain",
      "licenseUrl": "https://creativecommons.org/publicdomain/mark/1.0/",
      "modification": "Størrelsestilpasset uten oppskalering og konvertert til WebP.",
      "assetKind": "illustration"
    },
    "vilhelm_dybwad": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Vilhelm-dybwad.png",
      "credit": "Christoffer Gade Rude / Oslo Museum (OB.F12819æ)",
      "license": "Public domain",
      "licenseUrl": "https://creativecommons.org/publicdomain/mark/1.0/",
      "modification": "Størrelsestilpasset uten oppskalering og konvertert til WebP."
    },
    "marit_moum_aune": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Marit_Moum_Aune.jpg",
      "credit": "Trond Rømo",
      "license": "CC BY 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
      "modification": "Konvertert til WebP uten beskjæring eller oppskalering.",
      "assetKind": "illustration"
    },
    "aud_schonemann": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Aud_Sch%C3%B8nemann_1970_(cropped).jpeg",
      "credit": "Rigmor Dahl Delphin",
      "license": "CC BY-SA 3.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0",
      "modification": "Størrelsestilpasset uten oppskalering og konvertert til WebP."
    },
    "bokken_lasson": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Bokken_Lasson_TM_T01046a.jpg",
      "credit": "Ukjent fotograf / Oslo Museum (TM.T01046a)",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "modification": "Størrelsestilpasset uten oppskalering og konvertert til WebP."
    },
    "gustav_berg_jaeger": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Gustav_Berg-J%C3%A6ger_i_Kringkastingsselskapet_AS_1925_-_Wilse_-_NF.WB_19287.jpg",
      "credit": "Anders Beer Wilse / Norsk Folkemuseum (NF.WB 19287)",
      "license": "Public domain",
      "licenseUrl": "https://creativecommons.org/publicdomain/mark/1.0/",
      "modification": "Størrelsestilpasset uten oppskalering og konvertert til WebP."
    },
    "torbjorn_yggeseth": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Torbj%C3%B8rn_Yggeseth_1960b.jpg",
      "credit": "UPI",
      "license": "Public domain",
      "licenseUrl": "https://creativecommons.org/publicdomain/mark/1.0/",
      "modification": "Størrelsestilpasset uten oppskalering og konvertert til WebP."
    },
    "jelena_valbe": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Yelena_V%C3%A4lbe_in_2021_-_01.jpg",
      "credit": "Idrettsdepartementet i Republikken Tatarstan",
      "license": "CC BY 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
      "modification": "Størrelsestilpasset uten oppskalering og konvertert til WebP."
    },
    "armin_kogler": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Holmenkollen_Ski_Festival_1980_DEX_PR_014286_(cropped).jpg",
      "credit": "Paul Andreas Røstad / DEXTRA Photo",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "modification": "Størrelsestilpasset uten oppskalering og konvertert til WebP."
    },
    "bjorn_wirkola": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Bj%C3%B8rn_Wirkola_(DEX_PR_000170).jpg",
      "credit": "Paul Andreas Røstad / DEXTRA Photo",
      "license": "CC BY 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
      "modification": "Størrelsestilpasset uten oppskalering og konvertert til WebP."
    },
    "julija_tsjepalova": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Julia_Tchepalova_by_Ivan_Isaev_from_Russian_Ski_Magazine.JPG",
      "credit": "Ivan Isaev / Russian Ski Magazine",
      "license": "CC BY 3.0",
      "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
      "modification": "Størrelsestilpasset uten oppskalering og konvertert til WebP."
    },
    "larissa_lazutina": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:%D0%9B%D0%B0%D0%B7%D1%83%D1%82%D0%B8%D0%BD%D0%B0_%D0%9B%D0%B0%D1%80%D0%B8%D1%81%D0%B0_%D0%95%D0%B2%D0%B3%D0%B5%D0%BD%D1%8C%D0%B5%D0%B2%D0%BD%D0%B0.jpg",
      "credit": "Det russiske forsvarsdepartementet",
      "license": "CC BY 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
      "modification": "Størrelsestilpasset uten oppskalering og konvertert til WebP."
    },
    "marjatta_kajosmaa": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Holmenkollen_Ski_Festival_1972_DEX_PR_014059_(cropped).jpg",
      "credit": "Paul Andreas Røstad / DEXTRA Photo",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "modification": "Størrelsestilpasset uten oppskalering og konvertert til WebP."
    },
    "torbjorn_falkanger": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Torbj%C3%B8rn_Falkanger_61136.jpeg",
      "credit": "Alf Schrøder",
      "license": "Public domain",
      "licenseUrl": "https://creativecommons.org/publicdomain/mark/1.0/",
      "modification": "Størrelsestilpasset uten oppskalering og konvertert til WebP."
    },
    "hallgeir_brenden": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Hallgeir_Brenden_-_Fo30141603170059.jpg",
      "credit": "Ukjent fotograf / Arkivverket (Billedbladet Nå, Fo30141603170059)",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "modification": "Størrelsestilpasset uten oppskalering og konvertert til WebP."
    },
    "reidar_andersen": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Reidar_Andersen_989.jpeg",
      "credit": "Ukjent fotograf / Norsk Bergverksmuseum",
      "license": "Public domain",
      "licenseUrl": "https://creativecommons.org/publicdomain/mark/1.0/",
      "modification": "Størrelsestilpasset uten oppskalering og konvertert til WebP."
    },
    "toralf_engan": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Toralf_Engan_1957.jpg",
      "credit": "Ukjent fotograf / Schrøder Foto i Trondheim",
      "license": "Public domain",
      "licenseUrl": "https://creativecommons.org/publicdomain/mark/1.0/",
      "modification": "Størrelsestilpasset uten oppskalering og konvertert til WebP."
    },
    "gregor_schlierenzauer": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:20150927_FIS_Summer_Grand_Prix_Hinzenbach_4650.jpg",
      "credit": "Ailura",
      "license": "CC BY-SA 3.0 at",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0/at/deed.en",
      "modification": "Størrelsestilpasset uten oppskalering og konvertert til WebP."
    },
    "marjo_matikainen": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Marjomatikainenkalstr%C3%B6m.jpg",
      "credit": "Motopark",
      "license": "CC BY-SA 3.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0",
      "modification": "Størrelsestilpasset uten oppskalering og konvertert til WebP."
    },
    "martin_koch": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Martin_Koch_(2011)_cropped.jpg",
      "credit": "Sławek (foto), César (utsnitt)",
      "license": "CC BY-SA 2.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0",
      "modification": "Størrelsestilpasset uten oppskalering og konvertert til WebP."
    },
    "matti_hautamaki": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Matti_Hautam%C3%A4ki_FIN.JPG",
      "credit": "Bjoertvedt",
      "license": "CC BY-SA 3.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0",
      "modification": "Størrelsestilpasset uten oppskalering og konvertert til WebP."
    },
    "toni_nieminen": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Toni_Nieminen_(FIN)_1992.jpg",
      "credit": "Ukjent fotograf / Lahti bymuseum (Finna)",
      "license": "CC BY 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
      "modification": "Størrelsestilpasset uten oppskalering og konvertert til WebP."
    },
    "ernst_vettori": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Ernst_Vettori_(AUT)_2016.jpg",
      "credit": "Ailura",
      "license": "CC BY-SA 3.0 at",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0/at/deed.en",
      "modification": "Størrelsestilpasset uten oppskalering og konvertert til WebP."
    },
    "helena_takalo": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Holmenkollen_Ski_Festival_1976_DEX_PR_014185_(cropped).jpg",
      "credit": "Paul Andreas Røstad / DEXTRA Photo",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "modification": "Størrelsestilpasset uten oppskalering og konvertert til WebP."
    },
    "helmut_recknagel": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Feldberg-_Internationales_Skispringen%3B_Helmut_Recknagel_mit_Skiern%3B_Portrait_-_LABW_-_Staatsarchiv_Freiburg_W_134_Nr._046981b.jpeg",
      "credit": "Willy Pragher / Landesarchiv Baden-Württemberg, Staatsarchiv Freiburg W 134 Nr. 046981b",
      "license": "CC BY 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
      "modification": "Størrelsestilpasset uten oppskalering og konvertert til WebP."
    },
    "hilkka_riihivuori": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Hilkka_Riihivuori_DEX_PR_014300.jpg",
      "credit": "Paul Andreas Røstad / DEXTRA Photo",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "modification": "Beskåret rundt utøveren og konvertert til WebP uten oppskalering."
    },
    "severin_freund": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Severin_Freund_(13172563724)_(cropped).jpg",
      "credit": "Fryta 73",
      "license": "CC BY-SA 2.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0",
      "modification": "Størrelsestilpasset uten oppskalering og konvertert til WebP."
    },
    "stefania_belmondo": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Stefania_Belmondo_1992.jpg",
      "credit": "Wayne77",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "modification": "Beskåret rundt utøveren og konvertert til WebP uten oppskalering."
    },
    "brit_pettersen": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Brit_Pettersen_DEX_PR_014292.jpg",
      "credit": "Paul Andreas Røstad / DEXTRA Photo",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "modification": "Størrelsestilpasset uten oppskalering og konvertert til WebP."
    },
    "noriaki_kasai": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:20170105_VST_Bischofshofen_2734_(cropped).jpg",
      "credit": "Ailura",
      "license": "CC BY-SA 3.0 at",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0/at/deed.en",
      "modification": "Størrelsestilpasset uten oppskalering og konvertert til WebP."
    },
    "sara_takanashi": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Sara_Takanashi_Hinterzarten2012.jpg",
      "credit": "MartinPutz",
      "license": "CC BY-SA 3.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0",
      "modification": "Størrelsestilpasset uten oppskalering og konvertert til WebP."
    },
    "stefan_kraft": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:20190302_FIS_NWSC_Seefeld_Medal_Ceremony_Stefan_Kraft_850_6737.jpg",
      "credit": "Granada",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "modification": "Størrelsestilpasset uten oppskalering og konvertert til WebP."
    },
    "anette_boe": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Anette_B%C3%B8e_(NOR)_2019.jpg",
      "credit": "Ailura",
      "license": "CC BY-SA 3.0 Austria",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0/at/",
      "modification": "Størrelsestilpasset uten oppskalering og konvertert til WebP."
    },
    "odd_bjorn_hjelmeset": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Odd-Bj%C3%B8rn_Hjelmeset_(NOR).jpg",
      "credit": "Lennart Kjellman",
      "license": "CC BY-SA 3.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0/",
      "modification": "Størrelsestilpasset uten oppskalering og konvertert til WebP."
    },
    "arne_hoel": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Arne_Hoel_1948.jpg",
      "credit": "Ukjent fotograf / Norsk Bergverksmuseum",
      "license": "Public domain",
      "licenseUrl": "https://creativecommons.org/publicdomain/mark/1.0/",
      "modification": "Kilden viser et utsnitt av lagbildet fra St. Moritz i 1948. Konvertert til WebP uten oppskalering."
    },
    "adam_malysz": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Adam_Malysz.jpg",
      "credit": "Cezary Piwowarski",
      "license": "CC BY 3.0",
      "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
      "modification": "Størrelsestilpasset uten beskjæring eller oppskalering og konvertert til WebP."
    },
    "berit_aunli": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Berit_Aunli_DEX_PR_014268_(cropped).jpg",
      "credit": "Paul Andreas Røstad / DEXTRA Photo",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "modification": "Størrelsestilpasset uten beskjæring eller oppskalering og konvertert til WebP."
    },
    "espen_bredesen": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Espen_Bredesen_(cropped).JPG",
      "credit": "Bjoertvedt",
      "license": "CC BY-SA 3.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0",
      "modification": "Størrelsestilpasset uten beskjæring eller oppskalering og konvertert til WebP."
    },
    "jens_weissflog": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:2017-10-03_FIS_SGP_2017_Klingenthal_0_Jens_Wei%C3%9Fflog.jpg",
      "credit": "Christian Bier",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "modification": "Størrelsestilpasset uten beskjæring eller oppskalering og konvertert til WebP."
    },
    "magnar_estenstad": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Magnar_Estenstad_1949.jpg",
      "credit": "Carl Normann / DigitaltMuseum",
      "license": "Public domain",
      "licenseUrl": "https://creativecommons.org/publicdomain/mark/1.0/",
      "modification": "Størrelsestilpasset uten beskjæring eller oppskalering og konvertert til WebP."
    },
    "simon_ammann": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Simon_Ammann_(2011).jpg",
      "credit": "Sławek",
      "license": "CC BY-SA 2.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0",
      "modification": "Størrelsestilpasset uten beskjæring eller oppskalering og konvertert til WebP."
    },
    "thomas_alsgaard": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Thomas_Alsgaard_(NOR)_2013.jpg",
      "credit": "Bysprinten",
      "license": "CC BY 2.0",
      "licenseUrl": "https://creativecommons.org/licenses/by/2.0",
      "modification": "Størrelsestilpasset uten beskjæring eller oppskalering og konvertert til WebP."
    },
    "alexander_lange_kielland": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Portrett_av_Alexander_Kielland_%286943431657%29.jpg",
      "credit": "E. Hohlenberg / Nasjonalbiblioteket",
      "license": "Public domain",
      "licenseUrl": "https://creativecommons.org/publicdomain/mark/1.0/",
      "modification": "Tilpasset visningsstørrelse uten oppskalering og konvertert til WebP."
    },
    "alf_rolfsen": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Alf_Rolfsen_IKL.jpg",
      "credit": "Ukjent fotograf / Illustrert norsk kunstnerleksikon",
      "license": "Public domain",
      "licenseUrl": "https://creativecommons.org/publicdomain/mark/1.0/",
      "modification": "Tilpasset visningsstørrelse uten oppskalering og konvertert til WebP."
    },
    "anton_ronneberg": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Anton_R%C3%B8nneberg_OB.%C3%9849_1149.jpg",
      "credit": "Leif Ørnelund / Oslo Museum, OB.Ø49/1149",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/",
      "modification": "Tilpasset visningsstørrelse uten oppskalering og konvertert til WebP."
    },
    "august_oddvar": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:August_Oddvar_%281933%29.jpg",
      "credit": "Ernest Rude / Oslo Museum, OB.RP18269b",
      "license": "CC BY-SA 3.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0/",
      "modification": "Tilpasset visningsstørrelse uten oppskalering og konvertert til WebP."
    },
    "axel_otto_normann": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:AxelOttoNormann.jpg",
      "credit": "Leif Ørnelund / Oslo Museum, OB.Ø49/1087",
      "license": "CC BY-SA 3.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0/",
      "modification": "Tilpasset visningsstørrelse uten oppskalering og konvertert til WebP."
    },
    "bjarte_hjelmeland": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Bjarte_Hjelmeland%2C_Nordiske_mediedager_2010.jpg",
      "credit": "Eirik Helland Urke / Nordiske Mediedager",
      "license": "CC BY-SA 2.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0/",
      "modification": "Tilpasset visningsstørrelse uten oppskalering og konvertert til WebP."
    },
    "david_knudsen": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:David_Knudsen_1922.jpg",
      "credit": "Anders Beer Wilse / Norsk Folkemuseum",
      "license": "Public domain",
      "licenseUrl": "https://creativecommons.org/publicdomain/mark/1.0/",
      "modification": "Tilpasset visningsstørrelse uten oppskalering og konvertert til WebP."
    },
    "edith_roger": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:EdithRoger-OB.%C3%98590959e.jpg",
      "credit": "Leif Ørnelund / Oslo Museum, OB.Ø59/0959e",
      "license": "CC BY-SA 3.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0/",
      "modification": "Tilpasset visningsstørrelse uten oppskalering og konvertert til WebP."
    },
    "egil_eide": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Skuespilleren_Egil_Eide_fotografert_av_Ernest_Rude%2C_1900_Oslo_Museum_TM.T01622.jpg",
      "credit": "Ernest Rude / Oslo Museum, TM.T01622",
      "license": "CC BY-SA 3.0 NO",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0/no/",
      "modification": "Tilpasset visningsstørrelse uten oppskalering og konvertert til WebP."
    },
    "ellen_horn": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Ellen_Horn_Oslo_Jazzfestival_2017_%28180354%29.jpg",
      "credit": "Tore Sætre / Wikimedia Commons",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/",
      "modification": "Tilpasset visningsstørrelse uten oppskalering og konvertert til WebP."
    },
    "froydis_armand": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Teknisk_museum_-_DEX_FS_000004_Fr%C3%B8ydis_Armand.jpg",
      "credit": "Frits Solvang / Norsk Teknisk Museum, DEX FS 000004",
      "license": "CC BY-SA 3.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0/",
      "modification": "Tilpasset visningsstørrelse uten oppskalering og konvertert til WebP."
    },
    "gerda_ring": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Gerda_Ring.jpeg",
      "credit": "Ernest Rude / Oslo Museum, OB.RP13875",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/",
      "modification": "Tilpasset visningsstørrelse uten oppskalering og konvertert til WebP."
    },
    "halvdan_eyvind_stokke": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Halvdan_Eyvind_Stokke_foto_1947.jpg",
      "credit": "Leif Ørnelund / Lokalhistoriewiki",
      "license": "CC BY-SA 3.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0/",
      "modification": "Tilpasset visningsstørrelse uten oppskalering og konvertert til WebP."
    },
    "johan_henrik_wiers_jenssen": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Johan_Henrik_Wiers-Jenssen.jpg",
      "credit": "Ernest Rude / Oslo Museum, OB.RP19077b",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/",
      "modification": "Tilpasset visningsstørrelse uten oppskalering og konvertert til WebP."
    },
    "kari_simonsen": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Kari_Simonsen.jpg",
      "credit": "Henrik Ørsted / Oslo Museum, OB.A11652",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/",
      "modification": "Tilpasset visningsstørrelse uten oppskalering og konvertert til WebP."
    },
    "knut_wigert": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Knut_Wigert_as_John_Gabriel_Borkman_in_1979.jpg",
      "credit": "Frits Solvang / DEXTRA Photo / Oslobilder",
      "license": "CC BY 3.0",
      "licenseUrl": "https://creativecommons.org/licenses/by/3.0/",
      "modification": "Tilpasset visningsstørrelse uten oppskalering og konvertert til WebP."
    },
    "lars_nordrum": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Maj-Britt_Nilsson_och_Lars_Nordrum%2C_Foto_-_Louis_Huch_1945.jpg",
      "credit": "Louis Huch / Svensk Filmindustri / Svenska Filminstitutet",
      "license": "Public domain",
      "licenseUrl": "https://creativecommons.org/publicdomain/mark/1.0/",
      "modification": "Tilpasset visningsstørrelse uten oppskalering og konvertert til WebP."
    },
    "liv_dommersnes": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Liv_Dommersnes_som_Jeanne_d%27Arc_%281954%29.jpg",
      "credit": "Fred Monclair / Oslo Museum, TM.T03245",
      "license": "CC BY-SA 3.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0/",
      "modification": "Tilpasset visningsstørrelse uten oppskalering og konvertert til WebP."
    },
    "ludvig_holberg": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Ludvig_Holberg_engraved_portrait.jpg",
      "credit": "Kranxoy / Wikimedia Commons",
      "license": "CC BY 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by/4.0/",
      "modification": "Tilpasset visningsstørrelse uten oppskalering og konvertert til WebP."
    },
    "marc_connelly": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Marc_Connelly_in_The_Green_Pastures_%28film%29_trailer.jpg",
      "credit": "Warner Bros. / The Green Pastures, filmtrailer",
      "license": "Public domain",
      "licenseUrl": "https://creativecommons.org/publicdomain/mark/1.0/",
      "modification": "Tilpasset visningsstørrelse uten oppskalering og konvertert til WebP."
    },
    "olaf_bull": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Olaf_Bull_1919_%28cropped%29.jpeg",
      "credit": "Anders Beer Wilse / Galleri Nor",
      "license": "Public domain",
      "licenseUrl": "https://creativecommons.org/publicdomain/mark/1.0/",
      "modification": "Tilpasset visningsstørrelse uten oppskalering og konvertert til WebP."
    },
    "olafr_havrevold": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:OlafrHavrevold.jpg",
      "credit": "Ukjent fotograf / Studentersamfundet i Trondhjem gjennem 25 år",
      "license": "Public domain",
      "licenseUrl": "https://creativecommons.org/publicdomain/mark/1.0/",
      "modification": "Tilpasset visningsstørrelse uten oppskalering og konvertert til WebP."
    },
    "otto_sverdrup": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Otto_Sverdrup.jpg",
      "credit": "L. Szacinski / Nasjonalbiblioteket",
      "license": "CC BY 2.0",
      "licenseUrl": "https://creativecommons.org/licenses/by/2.0/",
      "modification": "Tilpasset visningsstørrelse uten oppskalering og konvertert til WebP."
    },
    "rolf_stranger": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Rolf_Stranger%2C_1930.jpg",
      "credit": "Selmer Malvin Norland / Trondheim byarkiv",
      "license": "Public domain",
      "licenseUrl": "https://creativecommons.org/publicdomain/mark/1.0/",
      "modification": "Tilpasset visningsstørrelse uten oppskalering og konvertert til WebP."
    },
    "thorbjorn_harr": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Thorbj%C3%B8rn_Harr.jpg",
      "credit": "Birgit Fostervold / Wikimedia Commons",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/",
      "modification": "Tilpasset visningsstørrelse uten oppskalering og konvertert til WebP."
    },
    "albert_nordengen": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Albert_J%C3%B8rn_utsnitt.jpg",
      "credit": "Ola Marstein",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "alfredo_bensaude": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Alfredo_Bensa%C3%BAde_IST.jpg",
      "credit": "Hipersyl",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP",
      "assetKind": "illustration"
    },
    "almeida_garrett": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Almeida_Garrett_por_Guglielmi.jpg",
      "credit": "Pedro Augusto Guglielmi (fl. ca 1837-1852)",
      "license": "Public domain",
      "licenseUrl": "https://commons.wikimedia.org/wiki/Commons:Public_domain",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP",
      "assetKind": "illustration"
    },
    "ana_moura": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Ana_Moura_in_June_2010_(2).jpg",
      "credit": "hugo esteves from Vila Real de Santo Antonio, Portugal",
      "license": "CC BY 2.0",
      "licenseUrl": "https://creativecommons.org/licenses/by/2.0",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "anne_krigsvoll": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Anne_Krigsvoll_actress.jpg",
      "credit": "Trond Rømo",
      "license": "CC BY 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP",
      "assetKind": "illustration"
    },
    "anneke_von_der_lippe": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Faroe_stamp_317_film_barbara.jpg",
      "credit": "Postverk Føroya · Anneke von der Lippe som Barbara",
      "license": "Public domain",
      "licenseUrl": "https://creativecommons.org/publicdomain/mark/1.0/",
      "assetKind": "illustration",
      "modification": "Frimerkemotiv fra filmen Barbara, konvertert til WebP"
    },
    "antonio_de_oliveira_salazar": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Ant%C3%B3nio_de_Oliveira_Salazar_portrait_(by_Manuel_Alves_San_Payo)_%E2%80%93_Lisboa.jpg",
      "credit": "Manuel Alves de San Payo",
      "license": "Public domain",
      "licenseUrl": "https://commons.wikimedia.org/wiki/Commons:Public_domain",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "antonio_pedro_vasconcelos": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Antonio-Pedro_Vasconcelos_2019.jpg",
      "credit": "JACK BACK PACK",
      "license": "CC BY 3.0",
      "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "antonio_zambujo": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Ant%C3%B3nio_Zambujo.JPG",
      "credit": "Joseolgon",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "arne_durban": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:4778_Arne_Durban.jpg",
      "credit": "Heiberg, Sverre / Oslo Museum",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "ase_gruda_skard": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:%C3%85se_Gruda_Skard%2C_1941_(cropped).jpg",
      "credit": "Nasjonalbiblioteket",
      "license": "CC BY 2.0",
      "licenseUrl": "https://creativecommons.org/licenses/by/2.0",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "camane": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:FADO_CAMANE_a_film_by_Bruno_de_Almeida_4_crop.jpg",
      "credit": "Bruno de Almeida",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "carlos_mardel": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Carlos_Mardel.jpg",
      "credit": "Unidentified painter",
      "license": "Public domain",
      "licenseUrl": "https://commons.wikimedia.org/wiki/Commons:Public_domain",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP",
      "assetKind": "illustration"
    },
    "carminho": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Carminho.jpg",
      "credit": "akaTolan",
      "license": "CC BY 2.0",
      "licenseUrl": "https://creativecommons.org/licenses/by/2.0",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "carsten_smith": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Carsten_Smith_Sametingets_25-%C3%A5rsjubileum_(cropped).jpg",
      "credit": "Mika Saijets, Sámediggi",
      "license": "CC BY 2.0",
      "licenseUrl": "https://creativecommons.org/licenses/by/2.0",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "christian_skredsvig": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Christian_Skredsvig_(1910).jpg",
      "credit": "Ukjent fotograf / Oslo Museum, OB.F06428a",
      "license": "CC BY-SA 3.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "christopher_hornsrud": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Hornsrud.jpg",
      "credit": "Ukjent fotograf / Dagbladet",
      "license": "Public domain",
      "licenseUrl": "https://commons.wikimedia.org/wiki/Commons:Public_domain",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "colin_archer": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Portrett_av_Colin_Archer.jpg",
      "credit": "Nasjonalbiblioteket",
      "license": "CC BY 2.0",
      "licenseUrl": "https://creativecommons.org/licenses/by/2.0",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "dronning_maud": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Dronning_Maud.jpg",
      "credit": "Mittet & Co.",
      "license": "Public domain",
      "licenseUrl": "https://commons.wikimedia.org/wiki/Commons:Public_domain",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "eca_de_queiros": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:E%C3%A7a_de_Queir%C3%B3s_c._1882.jpg",
      "credit": "Photographia Contemporanea / O Contemporâneo, no. 108, 1882",
      "license": "Public domain",
      "licenseUrl": "https://commons.wikimedia.org/wiki/Commons:Public_domain",
      "modification": "Størrelsestilpasset uten beskjæring og konvertert til WebP"
    },
    "einar_skavlan": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Einar_Skavlan_OB.%C3%9849_1150.jpg",
      "credit": "Leif Ørnelund",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "eirik_stubo": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Eirik_Stub%C3%B8.jpg",
      "credit": "Frankie Fouganthin",
      "license": "CC BY-SA 3.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "erna_solberg": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Erna_Solberg%2C_EPP_Congress_2025_Valencia_Day_1_(54484743746%2C_cropped).jpg",
      "credit": "European People's Party",
      "license": "CC BY 2.0",
      "licenseUrl": "https://creativecommons.org/licenses/by/2.0",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "fernando_pessoa": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:216_2310-Fernando-Pessoa.jpg",
      "credit": "S.A. e Maria José de Lencastre",
      "license": "Public domain",
      "licenseUrl": "https://commons.wikimedia.org/wiki/Commons:Public_domain",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "fritz_heinrich_frolich": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Carl_Peter_Lehmann_-_Fritz_Heinrich_Fr%C3%B8lich_-_OK-10491B_-_National_Museum_of_Art%2C_Architecture_and_Design.jpg",
      "credit": "Carl Peter Lehmann",
      "license": "Public domain",
      "licenseUrl": "https://commons.wikimedia.org/wiki/Commons:Public_domain",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP",
      "assetKind": "illustration"
    },
    "gago_coutinho": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Gago_Coutinho_e_Sacadura_Cabral.jpg",
      "credit": "Ukjent fotograf",
      "license": "Public domain",
      "licenseUrl": "https://commons.wikimedia.org/wiki/Commons:Public_domain",
      "modification": "Beskåret rundt Gago Coutinho, til høyre i originalbildet, og konvertert til WebP"
    },
    "gard_b_eidsvold": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Gard_Eidsvold.jpg",
      "credit": "nrkbeta",
      "license": "CC BY-SA 2.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "gerd_grieg": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:GerdEgede-Nissen-TM.T03077.jpg",
      "credit": "Aage Rasmussen",
      "license": "CC BY-SA 3.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "gerd_liv_valla": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Gerd-Liv_Valla_(2009).jpg",
      "credit": "Jarvin",
      "license": "CC BY 3.0",
      "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "gunnar_heiberg": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Gunnar_Heiberg_1928.png",
      "credit": "Ukjent opphavsperson",
      "license": "Public domain",
      "licenseUrl": "https://commons.wikimedia.org/wiki/Commons:Public_domain",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "hagbarth_schytte_berg": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Hagbarth_Schytte-Berg_MR-05718_(cropped).jpg",
      "credit": "Mathias Røstad / NTNU UB",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "halvdan_koht": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Halvdan_Koht_-_Oslo_Museum.jpg",
      "credit": "Ukjent fotograf / DigitaltMuseum",
      "license": "CC BY-SA 3.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "hans_nielsen_hauge": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Hans_Nielsen_Hauge.jpg",
      "credit": "Ukjent kunstner",
      "license": "Public domain",
      "licenseUrl": "https://commons.wikimedia.org/wiki/Commons:Public_domain",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP",
      "assetKind": "illustration"
    },
    "harald_aars": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Harald_Aars.jpg",
      "credit": "Ukjent fotograf / Nasjonalbiblioteket",
      "license": "Public domain",
      "licenseUrl": "https://commons.wikimedia.org/wiki/Commons:Public_domain",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "harald_schjelderup": {
      "source": "snl",
      "sourcePage": "https://snl.no/Harald_Krabbe_Schjelderup",
      "credit": "Ukjent fotograf · portrett av Harald Krabbe Schjelderup, 1934",
      "license": "Public domain",
      "licenseUrl": "https://creativecommons.org/publicdomain/mark/1.0/",
      "modification": "Størrelsestilpasset uten beskjæring og konvertert til WebP"
    },
    "henrik_sorensen": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Henrik_S%C3%B8rensen_OB.F06440.jpg",
      "credit": "Ukjent fotograf / Oslo Museum, OB.F06440",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "herman_wildenvey": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:35._Herman_Wildenwey_sic_-_no-nb_digifoto_20160309_00143_blds_02079.jpg",
      "credit": "Ernest Rude",
      "license": "Public domain",
      "licenseUrl": "https://commons.wikimedia.org/wiki/Commons:Public_domain",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "ivar_aasen": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Ivar_Aasen%2C_1871_IAAM-F-00001.jpg",
      "credit": "Carl Christian Wischmann / Ivar Aasen-tunet",
      "license": "CC BY-SA 3.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0",
      "modification": "Størrelsestilpasset uten beskjæring og konvertert til WebP"
    },
    "jan_gehl": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Jan_Gehl_2006.jpg",
      "credit": "Gene Driskell,  Atlanta, GA",
      "license": "CC BY-SA 2.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "jo_visdal": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Menga_Schjelderup-Ebbe_bust_of_Jo_Visdal_3.jpg",
      "credit": "photo/copyright: Linda Visdal Berglund. Sculpture: Menga Schjelderup-Ebbe",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP",
      "assetKind": "illustration"
    },
    "joao_botelho": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:JoaoBotelho.png",
      "credit": "Academia Portuguesa de Cinema",
      "license": "CC BY 3.0",
      "licenseUrl": "https://creativecommons.org/licenses/by/3.0",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "johan_sverdrup": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Johan_Sverdrup_portr%C3%A4tt.jpg",
      "credit": "Ukjent fotograf / Oscar II, Mina memoarer II",
      "license": "Public domain",
      "licenseUrl": "https://commons.wikimedia.org/wiki/Commons:Public_domain",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "johannes_flintoe": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Adolph_Tidemand_-_Johannes_Flintoe_-_Norsk_portrettarkiv_-_Riksantikvaren_-_F000413.jpg",
      "credit": "Adolph Tidemand",
      "license": "Public domain",
      "licenseUrl": "https://commons.wikimedia.org/wiki/Commons:Public_domain",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP",
      "assetKind": "illustration"
    },
    "jorgen_lovland": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:J._L%C3%B8vland_-_no-nb_digifoto_20160420_00234_NB_NS_NM_10313_(cropped).jpg",
      "credit": "Narve Skarpmoen",
      "license": "Public domain",
      "licenseUrl": "https://commons.wikimedia.org/wiki/Commons:Public_domain",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "jose_luis_monteiro": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Jos%C3%A9_Lu%C3%ADs_Monteiro_(Exposition_Universelle_Internationale._Paris%2C_1900._Section_portugaise).png",
      "credit": "Ukjent fotograf / Bibliothèque nationale de France",
      "license": "Public domain",
      "licenseUrl": "https://commons.wikimedia.org/wiki/Commons:Public_domain",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "jose_saramago": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:JSJoseSaramago.jpg",
      "credit": "Ukjent fotograf / Presidencia de la Nación Argentina",
      "license": "CC BY 2.0",
      "licenseUrl": "https://creativecommons.org/licenses/by/2.0",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "katie_paterson": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Katie_Paterson_(17055627890).jpg",
      "credit": "ESA_events",
      "license": "CC BY-SA 2.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "kjetil_traedal_thorsen": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Kjetil_Thorsen_showing_Sn%C3%B8hetta.jpg",
      "credit": "Fawaz.tairou",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "modification": "Beskåret rundt Kjetil Trædal Thorsen og konvertert til WebP"
    },
    "lars_haetta": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:LarsJacobsenHaetta.jpg",
      "credit": "Sophus Tromholt",
      "license": "Public domain",
      "licenseUrl": "https://commons.wikimedia.org/wiki/Commons:Public_domain",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "lars_utne": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Christian_Krohg_-_Lars_Utne_-_Norsk_portrettarkiv_-_Riksantikvaren_-_U000051_(cropped).jpg",
      "credit": "Christian Krohg",
      "license": "Public domain",
      "licenseUrl": "https://commons.wikimedia.org/wiki/Commons:Public_domain",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP",
      "assetKind": "illustration"
    },
    "mads_ousdal": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Mads_Ousdal_som_Peer_Gynt_2014.jpg",
      "credit": "Peer-gynt",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "manuel_da_maia": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Manuel_da_Maia.png",
      "credit": "Ukjent kunstner / Rádio e Televisão de Portugal",
      "license": "Public domain",
      "licenseUrl": "https://commons.wikimedia.org/wiki/Commons:Public_domain",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP",
      "assetKind": "illustration"
    },
    "marcelo_caetano": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Marcello_caetano.jpg",
      "credit": "http://www.uned.es",
      "license": "CC BY 2.5",
      "licenseUrl": "https://creativecommons.org/licenses/by/2.5",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "mario_soares": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:M%C3%A1rio_Soares_(2003)_portrait.jpg",
      "credit": "I (Velho) changed the shape of the picture",
      "license": "CC BY 3.0 br",
      "licenseUrl": "https://creativecommons.org/licenses/by/3.0/br/deed.en",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "mariza": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Mariza_ZMF_2015_jm41832.jpg",
      "credit": "joergens.mi",
      "license": "CC BY-SA 3.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "nic_waal": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Nic._Waal.jpg",
      "credit": "Ukjent fotograf / Oslo Museum, OB.F06057a",
      "license": "CC BY-SA 3.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "nikolai_astrup": {
      "source": "nasjonalmuseet",
      "sourcePage": "https://www.nasjonalmuseet.no/samlingen/objekt/NG.K_H.1968.0099",
      "credit": "Nikolai Astrup / Nasjonalmuseet · foto Dag Andre Ivarsøy",
      "assetKind": "illustration",
      "license": "Public domain",
      "licenseUrl": "https://creativecommons.org/publicdomain/mark/1.0/",
      "modification": "Størrelsestilpasset uten beskjæring og konvertert til WebP"
    },
    "ole_paus": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Ole_Paus_Kongshaugfestivalen_2019_(222958).jpg",
      "credit": "Tore Sætre",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "oscar_ii": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Portr%C3%A4tt_av_Oscar_II_i_amiralsuniform._1900-1907._Foto_Lars_Larsson.jpg",
      "credit": "Lars Larsson",
      "license": "Public domain",
      "licenseUrl": "https://commons.wikimedia.org/wiki/Commons:Public_domain",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "oscar_wergeland": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Oscar_Wergeland_selvportrett.jpg",
      "credit": "Oscar Wergeland",
      "license": "CC BY-SA 3.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP",
      "assetKind": "illustration"
    },
    "paal_berg": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Paal_Berg_OB.Z07063.jpg",
      "credit": "Thorleif Wardenær",
      "license": "CC BY-SA 3.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "peter_andreas_blix": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Peter_Andreas_Blix.jpg",
      "credit": "Ukjent opphavsperson",
      "license": "Public domain",
      "licenseUrl": "https://commons.wikimedia.org/wiki/Commons:Public_domain",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "raoul_mesnier_du_ponsard": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:RAUL_MESNIER.png",
      "credit": "Ukjent opphavsperson",
      "license": "Public domain",
      "licenseUrl": "https://commons.wikimedia.org/wiki/Commons:Public_domain",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "rolf_nesch": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:72334_Rolf_Nesch.jpg",
      "credit": "Ukjent fotograf / Oslo Museum, OB.F06444c",
      "license": "Public domain",
      "licenseUrl": "https://commons.wikimedia.org/wiki/Commons:Public_domain",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "rolf_soder": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:55052_Rolf_S%C3%B8der.jpg",
      "credit": "Leif Ørnelund",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "sacadura_cabral": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:ArturDeSacaduraFreireCabral1.jpg",
      "credit": "Ukjent opphavsperson",
      "license": "Public domain",
      "licenseUrl": "https://commons.wikimedia.org/wiki/Commons:Public_domain",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "salgueiro_maia": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Fernando_Jos%C3%A9_Salgueiro_Maia.jpg",
      "credit": "Natércia Maia",
      "license": "CC0",
      "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/deed.en",
      "modification": "Størrelsestilpasset uten beskjæring og konvertert til WebP"
    },
    "sophia_de_mello_breyner_andresen": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Sophia_Mello_Breyner_Andersen.png",
      "credit": "Bottelho",
      "license": "CC BY-SA 3.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0/",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP",
      "assetKind": "illustration"
    },
    "teresa_villaverde": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Teresa_Villaverde.jpg",
      "credit": "Paul Katzenberger",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "theodor_kittelsen": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Theodor_Kittelsen_-_Self-Portrait_-_Google_Art_Project.jpg",
      "credit": "Theodor Kittelsen",
      "license": "Public domain",
      "licenseUrl": "https://commons.wikimedia.org/wiki/Commons:Public_domain",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP",
      "assetKind": "illustration"
    },
    "thor_heyerdahl": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:ThorHeyerdahl.jpg",
      "credit": "uncredited",
      "license": "Public domain",
      "licenseUrl": "https://commons.wikimedia.org/wiki/Commons:Public_domain",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "vebjorn_sand": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Vebj%C3%B8rn_Sand%2C_Roseslottet%2C_Oslo%2C_2020.jpg",
      "credit": "Haakon Sand",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "waldemar_christopher_brogger": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Waldemar_Christofer_Br%C3%B8gger2.jpg",
      "credit": "Anders Beer Wilse",
      "license": "Public domain",
      "licenseUrl": "https://commons.wikimedia.org/wiki/Commons:Public_domain",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    },
    "yngve_hagensen": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Yngve_Hagensen.jpg",
      "credit": "GAD",
      "license": "CC BY-SA 3.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0",
      "modification": "Størrelsestilpasset uten beskjæring og komprimert som WebP"
    }
  };

  function apply(person) {
    if (!person || person.image || person.cardImage || person.imageCard
      || person.portrait || person.portraitImage || person.photo || person.frontImage
      || !Object.prototype.hasOwnProperty.call(portraits, person.id)) return person;

    const file = `bilder/kort/people/${person.id}.webp`;
    return {
      ...person,
      image: file,
      cardImage: file,
      imageMeta: { source: "wikimedia_commons", ...portraits[person.id] }
    };
  }

  Reflect.set(global, "HGPeoplePortraits", { apply });
})(window);
