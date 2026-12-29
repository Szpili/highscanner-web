import { fee } from "./config";

// Zmień datę przy każdej zmianie treści. Przed startem usługi wpisz dzień wejścia w życie.
export const termsVersion = "projekt z 29 grudnia 2026 r.";
const mail = "kontakt@highscanner.pl";
const zl = (n: number) => n.toFixed(2).replace(".", ",") + " zł";

export type Section = { title: string; items: string[] };

// Jedno źródło treści: strona /regulamin-premium i plik z potwierdzeniem umowy.
export function terms(seller: string): Section[] {
  return [
    {
      title: "Kto świadczy usługę",
      items: [
        `Usługę HighScanner Premium świadczy ${seller}, dalej „my”. Napisz do nas na ${mail}.`,
        "Regulamin dotyczy tylko płatnej usługi telefonów do aptek. Wyszukiwarka cen na highscanner.pl jest darmowa i nie wymaga zamówienia.",
      ],
    },
    {
      title: "Na czym polega usługa",
      items: [
        "W Twoim imieniu dzwoni do aptek automat głosowy (bot). Dzwoni po kolei do najwyżej 5 aptek w wybranym mieście i pyta o dostępność, cenę i termin ważności leku. Na początku każdej rozmowy mówi, że jest automatem.",
        "Jeśli o to poprosisz, bot poprosi też o odłożenie leku na podane imię lub hasło. Lek odkładamy tylko w jednej aptece: gdy pierwsza się zgodzi, nie dzwonimy dalej.",
        "Dzwonimy do aptek, które mają u nas ofertę tej odmiany i numer telefonu. Pomijamy apteki, do których dzwoniliśmy w ciągu ostatnich 20 godzin, które nie życzą sobie telefonów albo mają cenę powyżej Twojego limitu. Dlatego aptek może być mniej niż 5.",
        "Dzwonimy od poniedziałku do piątku w godzinach 9–18 i w sobotę w godzinach 9–13.",
        "Nie sprzedajemy leków, nie pośredniczymy w ich sprzedaży, nie realizujemy recept i nie udzielamy porad medycznych. Lek kupujesz bezpośrednio w aptece, na jej zasadach.",
        "Przekazujemy to, co apteka powiedziała w chwili rozmowy. Bot może czegoś nie zrozumieć i wtedy oznaczamy wynik jako nieustalony. Nie gwarantujemy, że apteka ma lek, odłoży go ani że cena się nie zmieni.",
        "Gdy apteka poprosi o dane recepty, musisz zadzwonić do niej samodzielnie. Bot ich nie zna i nie podaje.",
        "Do każdego zlecenia dodajemy bezpłatnie 30 dni wglądu w ceny i dostępność leków, które bot ustalił w rozmowach z aptekami, także przy innych zleceniach. Przy każdej informacji podajemy datę rozmowy. Dostępność pokazujemy przez 48 godzin od rozmowy, a cenę przez 14 dni. Nie obiecujemy, że znajdziesz tam konkretny lek lub miasto, a dane mogą być już nieaktualne.",
        "Na końcu rozmowy bot może zadać aptece najwyżej 2 krótkie, ogólne pytania od nas. Nie dotyczą one Ciebie. Bot mówi, że to pytanie od serwisu, a apteka może je pominąć.",
      ],
    },
    {
      title: "Kto może zamówić",
      items: [
        "Możesz zamówić usługę, jeśli masz ukończone 18 lat i ważną receptę na lek, o który pytamy.",
        "Potrzebujesz urządzenia z internetem i aktualną przeglądarką oraz możliwości zrobienia przelewu BLIK na telefon.",
        "Nie wpisuj w formularzu numeru PESEL, kodu recepty, danych innych osób ani treści niezgodnych z prawem.",
      ],
    },
    {
      title: "Zamówienie i płatność",
      items: [
        "Wypełniasz formularz, zaznaczasz wymagane oświadczenia i klikasz przycisk zamówienia. Przed kliknięciem możesz poprawić wszystkie dane. Kliknięcie oznacza zawarcie umowy o wykonanie jednego zlecenia. To nie jest abonament.",
        `Cena za jedno zlecenie wynosi ${zl(fee)}. To cena końcowa i jednorazowa, bez dodatkowych opłat z naszej strony. Płacisz za telefony do aptek, a wgląd w dane z rozmów jest bezpłatnym dodatkiem.`,
        "Płacisz z góry, przelewem BLIK na telefon. Wpłać dokładnie kwotę z ekranu płatności, a w tytule wpisz tylko kod zlecenia. Nie wpisuj nazwy leku.",
        "Wpłaty sprawdzamy kilka razy dziennie. Nieopłaconego zlecenia nie wykonujemy i nic za nie nie płacisz.",
        `Gdy wpłata ma złą kwotę albo tytuł bez kodu, napisz na ${mail}. Przypiszemy ją do zlecenia albo zwrócimy.`,
        "Na stronie zlecenia możesz pobrać potwierdzenie umowy razem z regulaminem. Zapisz je u siebie.",
      ],
    },
    {
      title: "Wykonanie zlecenia",
      items: [
        "Zaczynamy dzwonić najpóźniej 3 dni robocze po zaksięgowaniu wpłaty. Jeśli nie zdążymy, możesz anulować zlecenie i dostać całą kwotę z powrotem.",
        "Usługa jest wykonana w całości, gdy apteka odłoży lek, gdy zadzwonimy do 5 aptek albo gdy nie ma już kolejnej apteki, do której możemy zadzwonić zgodnie z tym regulaminem.",
        "Wyniki widzisz pod prywatnym linkiem do zlecenia. Każdy, kto ma ten link, może zobaczyć zlecenie, więc nikomu go nie wysyłaj.",
        "Wgląd w dane z rozmów zaczyna się z pierwszym telefonem w Twoim zleceniu i kończy sam po 30 dniach. Nic się nie odnawia i nic nie dopłacasz. Korzystasz z niego pod tym samym linkiem, tylko na własny użytek.",
      ],
    },
    {
      title: "Anulowanie, odstąpienie od umowy i zwroty",
      items: [
        "Możesz odstąpić od umowy w ciągu 14 dni od jej zawarcia, bez podawania przyczyny. Wystarczy kliknąć „Anuluj zlecenie” na stronie zlecenia albo wysłać nam oświadczenie przed upływem tego terminu, na przykład e-mailem. Możesz użyć wzoru z końca regulaminu, ale nie musisz.",
        "Dzwonimy przed upływem 14 dni tylko dlatego, że prosisz o to w formularzu. Gdy wykonamy całą usługę, tracisz prawo do odstąpienia od umowy.",
        "Zwracamy całą kwotę, gdy zlecenie zostanie anulowane przed pierwszym telefonem, niezależnie od tego, czy anulujesz je Ty, czy my.",
        "Zwracamy całą kwotę, gdy żadna apteka nie odbierze albo gdy nie ma apteki, do której możemy zadzwonić.",
        `Gdy anulujesz zlecenie w trakcie dzwonienia, płacisz tylko za rozmowy, które apteki odebrały: jedną piątą ceny (${zl(fee / 5)}) za każdą. Resztę zwracamy.`,
        "Anulowanie zlecenia albo odstąpienie od umowy kończy też wgląd w dane z rozmów. Nie potrącamy za niego nic. Gdy zwracamy pieniądze, bo żadna apteka nie odebrała, wgląd zostaje do końca 30 dni. Z samego wglądu możesz zrezygnować w każdej chwili.",
        "Gdy my przerwiemy zlecenie w trakcie dzwonienia, zwracamy całą kwotę.",
        "Gdy apteki odebrały, ale nie mają leku albo nie chcą go odłożyć, zwrotu nie ma, bo telefony zostały wykonane. Nie ogranicza to Twojego prawa do reklamacji.",
        `Pieniądze zwracamy najpóźniej 14 dni od anulowania albo zakończenia zlecenia, tą samą drogą, którą przyszła wpłata, chyba że zgodzisz się na inną. Nic Cię to nie kosztuje. Jeśli zwrot nie dotarł, napisz na ${mail} i podaj kod zlecenia.`,
      ],
    },
    {
      title: "Reklamacje",
      items: [
        "Odpowiadamy za wykonanie usługi zgodnie z umową. Jeśli coś poszło nie tak, na przykład bot źle zapisał odpowiedź apteki albo z naszej winy nie ustalił wyniku, złóż reklamację.",
        `Napisz na ${mail}. Podaj kod zlecenia, opisz problem i powiedz, czego oczekujesz: ponownych telefonów, obniżenia ceny czy zwrotu.`,
        "Odpowiemy w ciągu 14 dni od otrzymania reklamacji. Jeśli tego nie zrobimy, reklamacja jest uznana.",
        "W sporze z nami możesz skorzystać z bezpłatnej pomocy powiatowego lub miejskiego rzecznika konsumentów albo zwrócić się do wojewódzkiego inspektoratu Inspekcji Handlowej o pozasądowe rozwiązanie sporu. Informacje znajdziesz na uokik.gov.pl. Możesz też iść do sądu.",
      ],
    },
    {
      title: "Dane osobowe",
      items: [
        `Administratorem Twoich danych jest ${seller}. W sprawach danych pisz na ${mail}.`,
        "Przetwarzamy dane z formularza (odmiana, miasto, ilość, limit ceny, imię lub hasło, kontakt), wyniki rozmów, dane z przelewu i adres IP. Nazwa leku i informacja o recepcie to dane o zdrowiu.",
        "Dane przetwarzamy, żeby wykonać umowę (art. 6 ust. 1 lit. b RODO), a dane o zdrowiu tylko za Twoją wyraźną zgodą (art. 9 ust. 2 lit. a RODO). Na zachowanie nagrań rozmów potrzebujemy osobnej, dobrowolnej zgody. Dane z przelewu przechowujemy, bo wymagają tego przepisy podatkowe (art. 6 ust. 1 lit. c RODO). Adres IP służy do ochrony przed nadużyciami, a dane zlecenia do obsługi reklamacji i roszczeń (art. 6 ust. 1 lit. f RODO).",
        `Zgodę możesz wycofać w każdej chwili, klikając „Anuluj zlecenie” albo pisząc na ${mail}. Przestaniemy wtedy dzwonić i rozliczymy się jak przy anulowaniu. Wycofanie zgody nie wpływa na to, co zrobiliśmy wcześniej.`,
        "Aptece podajemy nazwę leku i ilość, a gdy prosisz o odłożenie, także imię lub hasło i informację, że masz receptę. Nie podajemy Twojego kontaktu.",
        "Dane mogą też otrzymać firmy, które pomagają nam działać: dostawca hostingu strony (Vercel, USA), operator telefoniczny i bank. Dane przekazywane do USA są chronione standardowymi klauzulami umownymi albo decyzją Komisji Europejskiej o odpowiednim poziomie ochrony.",
        "W każdej rozmowie dźwięk jest zapisywany tymczasowo, żeby bot mógł zrozumieć rozmówcę. Usuwamy go po rozmowie, najpóźniej w ciągu doby. Dłużej zachowujemy nagranie tylko wtedy, gdy zaznaczysz na to osobną zgodę w formularzu. Zachowane nagrania służą do ulepszania bota. Słychać w nich nazwę leku i ilość, a przy odłożeniu także imię lub hasło. Bez tej zgody usługa działa tak samo i kosztuje tyle samo.",
        `Zachowane nagranie usuwamy najpóźniej 30 dni po rozmowie. Zgodę na jego zachowanie możesz wycofać w każdej chwili, pisząc na ${mail} i podając kod zlecenia. Usuniemy wtedy nagrania, a zlecenie wykonamy bez nich.`,
        "Zapisujemy wynik każdej rozmowy. Informacje o aptece, leku, cenie, dostępności, terminie ważności i dacie rozmowy trafiają też do bazy, którą widzą inni pacjenci premium. Nie zapisujemy w niej Twojego imienia, kontaktu ani numeru zlecenia. Dopóki trzymamy Twoje zlecenie, dałoby się je połączyć z taką informacją po aptece i czasie rozmowy. Po usunięciu zlecenia zostają same informacje o aptece i leku.",
        "Imię lub hasło i kontakt usuwamy 7 dni po zamknięciu zlecenia, a pozostałe dane zlecenia po 30 dniach, ale nie wcześniej niż po zakończeniu wglądu w dane z rozmów. Nieopłacone zlecenia usuwamy po 30 dniach od złożenia. Dane potrzebne do rozpatrzenia trwającej reklamacji trzymamy do jej zakończenia. Dane z przelewu przechowujemy przez 5 lat od końca roku, w którym minął termin zapłaty podatku.",
        "Masz prawo do dostępu do danych, ich poprawienia, usunięcia, ograniczenia przetwarzania i przeniesienia oraz do sprzeciwu. Możesz też złożyć skargę do Prezesa Urzędu Ochrony Danych Osobowych.",
        "Podanie danych jest dobrowolne, ale bez nich nie wykonamy zlecenia. Nie podejmujemy wobec Ciebie zautomatyzowanych decyzji, które wywołują skutki prawne.",
      ],
    },
    {
      title: "Informacja dla aptek o nagrywaniu",
      items: [
        "Bot mówi na początku rozmowy, że jest automatem, a jeśli nagranie ma zostać zachowane, mówi także o tym i o celu. Rozmówca może się nie zgodzić, na przykład mówiąc „bez nagrywania”. Rozmowa toczy się wtedy dalej, a nagranie kasujemy po niej, najpóźniej w ciągu doby.",
        `Administratorem nagrania jest ${seller}. W każdej rozmowie dźwięk jest zapisywany tymczasowo, żeby bot mógł zrozumieć rozmówcę, i usuwany po niej, najpóźniej w ciągu doby. Zapowiedziane nagrania zachowujemy dłużej, żeby ulepszać rozpoznawanie mowy i odpowiedzi bota. To nasz prawnie uzasadniony interes (art. 6 ust. 1 lit. f RODO). Nie rozpoznajemy osób po głosie i nie publikujemy nagrań.`,
        "Zachowane nagranie usuwamy najpóźniej 30 dni po rozmowie. Dostęp mamy do niego tylko my i firmy, które przechowują lub przetwarzają je na nasze zlecenie.",
        `Rozmówca może sprzeciwić się nagraniu także później oraz żądać dostępu do niego, usunięcia albo ograniczenia przetwarzania. Wystarczy napisać na ${mail} i podać nazwę apteki oraz datę rozmowy. Może też złożyć skargę do Prezesa Urzędu Ochrony Danych Osobowych.`,
      ],
    },
    {
      title: "Postanowienia końcowe",
      items: [
        "Do Twojego zlecenia stosuje się regulamin z dnia zamówienia. Późniejsze zmiany go nie dotyczą.",
        "Stosuje się prawo polskie. Regulamin nie ogranicza praw, które dają Ci przepisy o ochronie konsumentów.",
      ],
    },
    {
      title: "Wzór oświadczenia o odstąpieniu od umowy",
      items: [
        `Adresat: ${seller}, ${mail}.`,
        "Ja, ................, odstępuję od umowy o wykonanie zlecenia HighScanner Premium o kodzie HS-........, zawartej dnia ................",
        "Imię i nazwisko, adres, data (oraz podpis, jeśli wysyłasz oświadczenie na papierze).",
      ],
    },
  ];
}

export const termsText = (seller: string) =>
  [
    `REGULAMIN USŁUGI HIGHSCANNER PREMIUM (${termsVersion})`,
    ...terms(seller).map(
      (s, i) =>
        `${i + 1}. ${s.title}\n` +
        s.items.map((t, j) => `${i + 1}.${j + 1}. ${t}`).join("\n"),
    ),
  ].join("\n\n");
