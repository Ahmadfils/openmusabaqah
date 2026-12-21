// ISO 3166-1 alpha-2 codes rendered to English names through Intl.DisplayNames.
// Values submitted with forms are the English country names so existing records match.

const REGION_CODES = `
AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ
BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ
CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ
DE DJ DK DM DO DZ
EC EE EG EH ER ES ET
FI FJ FK FM FO FR
GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY
HK HM HN HR HT HU
ID IE IL IM IN IO IQ IR IS IT
JE JM JO JP
KE KG KH KI KM KN KP KR KW KY KZ
LA LB LC LI LK LR LS LT LU LV LY
MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ
NA NC NE NF NG NI NL NO NP NR NU NZ
OM
PA PE PF PG PH PK PL PM PN PR PS PT PW PY
QA
RE RO RS RU RW
SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ
TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ
UA UG UM US UY UZ
VA VC VE VG VI VN VU
WF WS
YE YT
ZA ZM ZW
`
    .trim()
    .split(/\s+/);

export type CountryOption = { code: string; name: string };
export const DEFAULT_COUNTRY = 'Burundi';

let cached: CountryOption[] | null = null;

export function getCountries(): CountryOption[] {
    if (cached) return cached;
    let display: Intl.DisplayNames | null = null;
    try {
        display = new Intl.DisplayNames(['en'], { type: 'region' });
    } catch {
        display = null;
    }
    cached = REGION_CODES.map((code) => ({
        code,
        name: display?.of(code) || code,
    })).sort((left, right) => left.name.localeCompare(right.name));
    return cached;
}

export function countryCodeFor(country: string | null | undefined): string | null {
    const needle = String(country ?? '').trim().toLowerCase();
    if (!needle) return null;
    const match = getCountries().find(
        (option) => option.name.toLowerCase() === needle || option.code.toLowerCase() === needle,
    );
    return match?.code ?? null;
}
