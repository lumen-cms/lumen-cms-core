import countries from "flag-icons/country.json"
import "flag-icons/css/flag-icons.min.css"

// Destination catalog keys are slugs and include historical spellings.
const destinationCodes = new Map<string, string>([
  ["argentina", "ar"],
  ["australia", "au"],
  ["belgium", "be"],
  ["benin", "bj"],
  ["botswana", "bw"],
  ["brasil", "br"],
  ["cameroon", "cm"],
  ["canada", "ca"],
  ["cape-verde", "cv"],
  ["chile", "cl"],
  ["china", "cn"],
  ["costa-rica", "cr"],
  ["cuba", "cu"],
  ["dominican-republic", "do"],
  ["ecuador", "ec"],
  ["egypt", "eg"],
  ["france", "fr"],
  ["germany", "de"],
  ["ghana", "gh"],
  ["great-britain", "gb"],
  ["india", "in"],
  ["indonesia", "id"],
  ["ireland", "ie"],
  ["italy", "it"],
  ["japan", "jp"],
  ["kenya", "ke"],
  ["lesotho", "ls"],
  ["madagascar", "mg"],
  ["malawi", "mw"],
  ["malaysia", "my"],
  ["mali", "ml"],
  ["malta", "mt"],
  ["marocco", "ma"],
  ["mauritius", "mu"],
  ["mexico", "mx"],
  ["mozambique", "mz"],
  ["namibia", "na"],
  ["nepal", "np"],
  ["new-zealand", "nz"],
  ["nigeria", "ng"],
  ["peru", "pe"],
  ["philippines", "ph"],
  ["portugal", "pt"],
  ["scottland", "gb-sct"],
  ["senegal", "sn"],
  ["simbabwe", "zw"],
  ["singapore", "sg"],
  ["south-africa", "za"],
  ["spain", "es"],
  ["sri-lanka", "lk"],
  ["tanzania", "tz"],
  ["thailand", "th"],
  ["togo", "tg"],
  ["turkey", "tr"],
  ["united-arab-emirates", "ae"],
  ["usa", "us"],
  ["venezuela", "ve"],
  ["vietnam", "vn"],
  ["zanzibar", "tz"]
])

const isoCodes = new Set(countries.filter(country => country.iso).map(country => country.code))

export function destinationFlagCode(key?: string | null) {
  const slug = key?.trim().toLowerCase()
  if (!slug) return undefined
  return destinationCodes.get(slug) ?? (isoCodes.has(slug) ? slug : undefined)
}
