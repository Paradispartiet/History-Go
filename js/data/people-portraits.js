(function installPeoplePortraits(global) {
  "use strict";

  const portraits = {
    "eca_de_queiros": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:E%C3%A7a_de_Queir%C3%B3s_c._1882.jpg",
      "credit": "Photographia Contemporanea / O Contemporâneo, no. 108, 1882",
      "license": "Public domain",
      "licenseUrl": "https://commons.wikimedia.org/wiki/Commons:Public_domain",
      "modification": "Størrelsestilpasset uten beskjæring og konvertert til WebP"
    },
    "ivar_aasen": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Ivar_Aasen%2C_1871_IAAM-F-00001.jpg",
      "credit": "Carl Christian Wischmann / Ivar Aasen-tunet",
      "license": "CC BY-SA 3.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0",
      "modification": "Størrelsestilpasset uten beskjæring og konvertert til WebP"
    },
    "salgueiro_maia": {
      "sourcePage": "https://commons.wikimedia.org/wiki/File:Fernando_Jos%C3%A9_Salgueiro_Maia.jpg",
      "credit": "Natércia Maia",
      "license": "CC0",
      "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/deed.en",
      "modification": "Størrelsestilpasset uten beskjæring og konvertert til WebP"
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
