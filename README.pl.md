# Neos Easy Editor Package

[![Build](https://github.com/calmfoxpl/neos-easy-editor-package/actions/workflows/build.yml/badge.svg)](https://github.com/calmfoxpl/neos-easy-editor-package/actions/workflows/build.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

[English](README.md) | **Polski**

Wklej cały dokument do Neos CMS i dostań gotową stronę. Tekst skopiowany z Worda albo Google Docs trafia do Neos czysty, a jego zdjęcia, tabele i filmy stają się osobnymi elementami treści, w tym miejscu, które miały w dokumencie. Redaktor nie składa już długiego artykułu element po elemencie. Wkleja go, tak jak przywykł w WordPressie, a Neos zachowuje swoją uporządkowaną treść.

Pisanie w Neos dostaje ten sam skrót: szybkie menu, otwierane z klawiatury, dodaje kolejny element tam, gdzie stoi kursor. Piszesz tekst, naciskasz `Ctrl+Enter` (albo `/` w pustej linii), wpisujesz kilka liter słowa „zdjęcie” i naciskasz Enter.

To nie jest kolejny edytor. Pakiet rozszerza CKEditor, który Neos już ma, i tworzy te same elementy treści, które redaktor utworzyłby ręcznie.

## Możliwości

- **Wklejasz dokument, dostajesz elementy:** w elemencie tekstowym projektu wklejony dokument jest rozkładany na części. Tekst zostaje tekstem, każde zdjęcie staje się elementem ze zdjęciem, każda tabela elementem z tabelą, a link do YouTube stojący w osobnej linii elementem z filmem. Wszystko w kolejności z dokumentu.
- **Czysty tekst z Worda i Google Docs:** znikają znaczniki pakietu biurowego i puste akapity, akapity-listy Worda stają się prawdziwymi listami (także zagnieżdżonymi), stylowane fragmenty zamieniają się w pogrubienie, kursywę i podkreślenie, a nagłówki przesuwają się na poziomy, na które pozwala element tekstowy. *Nagłówek 1* z dokumentu nie konkuruje więc z tytułem strony.
- **Zdjęcia w jakości, w jakiej je wstawiono:** Word wkłada do HTML-a dla przeglądarki pomniejszoną kopię każdego zdjęcia, a oryginał do RTF-u w schowku. Pakiet bierze oryginał. Zdjęcia są zapisywane przez wysyłanie plików samego Neos, więc biblioteka mediów, kolekcje i renderowanie obrazów w projekcie traktują je jak każde inne.
- **Teksty alternatywne przechodzą razem ze zdjęciem:** opis, który zdjęcie ma w dokumencie, staje się tekstem alternatywnym elementu, bez etykiet, którymi Word go opakowuje.
- **Zrzuty ekranu i pliki zdjęć:** wklej zrzut ekranu albo upuść plik zdjęcia na tekst, a powstanie element ze zdjęciem pod akapitem.
- **Szybkie menu kolejnego elementu:** `Ctrl+Enter` (na Macu `Cmd+Enter`) w dowolnym polu edytowanym w treści albo `/` w pustej linii elementu tekstowego otwiera listę elementów, które mogą stanąć dalej. Pisanie ją przeszukuje, bez względu na polskie znaki i wielkość liter, strzałki przesuwają wybór, Enter dodaje element. Jeśli nowy element ma własny tekst, kursor już w nim stoi.
- **Element trafia tam, gdzie kursor:** w elemencie tekstowym tekst spod kursora przechodzi do osobnego elementu tekstowego, więc zdjęcie da się wstawić między dwa akapity gotowego tekstu bez wycinania i wklejania. Strona się nie przeładowuje.
- **Elementy projektu, zasady projektu:** menu pokazuje to, na co w danym miejscu pozwala kolekcja treści, w grupach, z nazwami i ikonami interfejsu Neos. Okna tworzenia i wszystko inne, co projekt podpina pod tworzenie elementu, działają, bo element tworzy sam interfejs Neos. Tam, gdzie lista jest długa, na górze są ulubione i ostatnio używane elementy.
- **Nic nie jest cięte w pół:** wklejony dokument trafia pod akapit, w którym stoi kursor, albo nad niego, jeśli kursor stoi na samym początku. Dokładnie w miejscu zastępowane jest tylko zaznaczenie.
- **Czystsze wklejanie wszędzie indziej:** nagłówki, zajawki i każde inne pole edytowane w treści dostają to samo czyszczenie. Elementy powstają tylko z elementu tekstowego i tylko tam, gdzie strona na nie pozwala.
- **Twoje typy węzłów:** jedno ustawienie mówi, który typ węzła trzyma tekst, zdjęcie, tabelę i film. Rodzaj, którego nie podasz, zostaje w tekście albo jest zostawiany edytorowi.
- **Gra według zasad projektu:** zostaje tylko formatowanie, na które pozwala element tekstowy, bo wklejony tekst przechodzi przez przetwarzanie samego edytora. Nowe elementy pojawiają się tylko tam, gdzie ograniczenia kolekcji treści dopuszczają ich typ. Wszystko trafia do obszaru roboczego redaktora jak każda inna zmiana i można to odrzucić.
- **Zdjęcia z sieci, pobierane ostrożnie:** zdjęcie, do którego dokument tylko linkuje (Google Docs, strona www), pobiera serwer: wyłącznie z publicznego internetu, z limitem rozmiaru, i zapisuje je tylko wtedy, gdy jego zawartość to PNG, JPEG, GIF albo WebP.
- **Tłumaczenia:** angielskie i polskie.

## Wymagania

| | Wersja |
|---|---|
| Neos | 8.3, 8.4, 9.1 |
| PHP | 8.2, 8.3, 8.4, 8.5 |
| Rozszerzenia PHP | `dom`, `json`; `curl` do pobierania zdjęć, do których dokument tylko linkuje |

Sprawdzone na Neos 8.4.10 (Neos UI 8.4.4, CKEditor 16) i na Neos 9.1.12 (Neos UI 9.1.6, CKEditor 47), oba na PHP 8.5, w przeglądarce Chromium, na dokumentach kopiowanych z Worda dla Maca 16.

## Instalacja

```bash
composer require calmfox/neos-easy-editor-package

./flow flow:cache:flush
```

Nie ma migracji ani tras. Potem wskaż pakietowi typy węzłów swojego projektu, patrz niżej. Dopóki tego nie zrobisz, pakiet działa z typami z `Neos.NodeTypes`, jeśli projekt je ma, a w przeciwnym razie tylko czyści wklejany tekst.

## Konfiguracja

```yaml
Calmfox:
  EasyEditor:
    blocks:
      # element tekstowy, w którym się pisze; dokument jest rozkładany tylko przy wklejeniu tutaj
      text:
        nodeType: 'Acme.Site:Content.Text'
        property: 'text'
      # zdjęcie; alternativeTextProperty jest opcjonalne
      image:
        nodeType: 'Acme.Site:Content.Image'
        property: 'image'
        alternativeTextProperty: 'alternativeText'
      # tabela, zapisywana jako czysty HTML (table, tr, th, td, colspan i rowspan)
      table:
        nodeType: 'Acme.Site:Content.Table'
        property: 'html'
      # film z YouTube; value to 'id', 'url' albo 'embedUrl'
      video:
        nodeType: 'Acme.Site:Content.Video'
        property: 'youtubeId'
        value: 'id'
      # nagłówek: dokument jest cięty także na nagłówkach; levels to poziomy, które ma element
      heading:
        nodeType: 'Acme.Site:Content.Heading'
        property: 'title'
        levelProperty: 'level'
        levels: ['h2', 'h3', 'h4']

    quickMenu:
      enabled: true
      keystroke: 'Ctrl+Enter'   # jeden skrót albo lista; 'Ctrl' oznacza też Cmd; ~ wyłącza skrót
      slash: true               # „/” w pustej linii elementu tekstowego też otwiera menu
      favourites:               # na górze listy, w tej kolejności; domyślnie typy z blocks
        - 'Acme.Site:Content.Image'
        - 'Acme.Site:Content.Gallery'
      recent: 4                 # ile ostatnio używanych elementów pokazać pod nimi

    images:
      fetchRemote: true     # pobieraj zdjęcia, do których dokument tylko linkuje
      maxBytes: 20971520    # największe zdjęcie, jakie pobierze serwer
      timeout: 15           # ile sekund czekać na jedno zdjęcie
```

Ustaw rodzaj na `~`, żeby go pominąć. Jego treść zostaje wtedy przy edytorze: tabela zostaje tabelą, jeśli element tekstowy ma `formatting.table`, a zdjęcie, którego edytor nie umie przyjąć, przepada, tak jak bez tego pakietu.

**Gdzie umieścić mapowanie.** Flow czyta ustawienia pakiet po pakiecie, w kolejności zależności. Wstaw mapowanie do pakietu, który ma `calmfox/neos-easy-editor-package` w `require` swojego `composer.json` (zwykle pakiet strony), albo do `Configuration/Settings.yaml` samej dystrybucji. W pakiecie, który od tego pakietu nie zależy, mogą wygrać ustawienia domyślne.

**Skrót szybkiego menu.** `Shift+Enter` jest celowo zostawiony w spokoju: łamie linię wewnątrz akapitu, w Neos tak samo jak w Wordzie, a osoby wklejające z Worda z niego korzystają. Projekt, który woli mieć pod nim menu, ustawia `keystroke: 'Shift+Enter'` i rezygnuje ze złamania linii. Skrót musi mieć klawisz modyfikujący; sam `Shift` liczy się tylko z klawiszami, które niczego nie wpisują, jak Enter.

**Limity wysyłania.** Zdjęcia z dokumentu są wysyłane tak, jak wysyła je inspektor, jedno żądanie na zdjęcie, więc obowiązują `upload_max_filesize` i `post_max_size` z PHP. O zdjęciu, którego serwer nie przyjął, pojawia się komunikat, a reszta dokumentu zostaje wklejona.

## Jak to działa

1. **W przeglądarce** wtyczka CKEditora podpina się pod obsługę schowka w edytorze. Porządkuje wklejony HTML i, w elemencie tekstowym, rozkłada go na bloki: tekst, zdjęcie, tabela, film.
2. **Tekst** przechodzi przez konwersję samego edytora, więc wynik jest dokładnie tym, co dałoby się napisać ręcznie przy opcjach formatowania tego elementu.
3. **Zdjęcia** są brane z RTF-u w schowku (Word), z adresów `data:` albo z wklejonych plików i wysyłane wysyłaniem plików interfejsu Neos. Ich typ jest czytany z pierwszych bajtów, a nie z tego, jak nazywa je źródło. Zdjęcia tylko podlinkowane zostają dla serwera.
4. **Jedna zmiana** idzie do serwera, `Calmfox.EasyEditor:InsertBlocks`. Wskazuje element tekstowy, tekst, który w nim zostaje, oraz bloki przed nim i po nim. Serwer sprawdza każdy blok jeszcze raz (tabela jest sprowadzana do samej struktury, adres zdjęcia musi być zwykłym http(s) w publicznym internecie), tworzy elementy i przeładowuje stronę.

Neos 8 i Neos 9 przechowują treść inaczej, więc część serwerowa rozmawia z repozytorium treści przez jeden mały interfejs, `Service\Content`, z osobną implementacją dla każdej wersji: obiekty węzłów w Neos 8, polecenia w Neos 9. Pakiet sam wybiera tę, która pasuje do zainstalowanego Neos. Część przeglądarkowa to ten sam plik dla obu wersji; działa z CKEditorem z Neos 8 (16) i z Neos 9 (47).

Element tekstowy, do którego wklejono, zachowuje pierwszy fragment tekstu, więc żaden element nie jest usuwany, a automatyczny zapis edytora nie wchodzi z niczym w konflikt.

Szybkie menu idzie krótszą drogą. Lista elementów pochodzi z interfejsu Neos (to, co może stanąć w danym miejscu, pogrupowane i nazwane jak w jego własnym oknie), tworzenie też: menu uruchamia „utwórz element” interfejsu z wybranym już typem. Tylko gdy kursor stoi w środku tekstu, pakiet wysyła najpierw własną zmianę, `Calmfox.EasyEditor:SplitText`, która przenosi tekst spod kursora do nowego elementu tekstowego. Serwer renderuje obie połowy i odsyła je, więc przeglądarka nigdy nie pokazuje tekstu, którego serwer nie ma. Samo menu żyje w edytowanej stronie wewnątrz shadow root: style witryny do niego nie sięgają, a jego klawisze nie trafiają ani do edytora, ani do skrótów interfejsu Neos.

## Czego pakiet nie obejmuje

- **Serwisy wideo inne niż YouTube.** Inne linki zostają linkami.
- **Pusty element tekstowy nie jest zastępowany.** Element dodany z pustego elementu tekstowego staje za nim, a pusty tekst zostaje.
- **Cięcie wewnątrz akapitu.** Szybkie menu dodaje pod akapitem, w którym stoi kursor, albo nad nim, gdy kursor stoi na samym początku, tak jak wklejanie.
- **Zdjęcia w tabelach.** Element z tabelą trzyma tekst; zdjęcia z komórek przepadają.
- **Rysunki, wykresy i pola tekstowe z Worda.** Trafiają do schowka jako metapliki, których żadna przeglądarka nie pokaże. Tekst zostaje wklejony, a komunikat mówi, ile zdjęć trzeba dodać ręcznie.
- **Zdjęcia z Worda dla Windows bez RTF-u.** Tam HTML podaje tylko nazwy plików na dysku autora, a zdjęcia są czytane z RTF-u w schowku. Gdy przeglądarka go nie udostępnia, tekst zostaje wklejony, a komunikat mówi, ilu zdjęć brakuje.
- **Kadrowanie zrobione w Wordzie,** gdy schowek ma tylko nieprzycięty oryginał. Jeśli dokument niesie też zdjęcie w takiej postaci, w jakiej je widać (adres `data:`), pakiet bierze tę kopię zamiast oryginału.

## Rozwój

Testy PHP obejmują rdzeń niezależny od frameworka (które bloki serwer przyjmuje, lista dozwolonych znaczników tabeli, typy zdjęć, adresy, z których wolno pobierać zdjęcia) oraz powiązania, które spotykają się dopiero w Neos: identyfikatory tłumaczeń w obu językach, typ zmiany i jego klasa, skrypt wskazany w ustawieniach. Nie potrzebują ani Neos, ani bazy danych:

```bash
phpunit -c phpunit.xml.dist
```

Wystarczy dowolny PHPUnit od wersji 10; pakiet nie wymaga własnego `composer install`.

Wtyczka edytora leży w `Resources/Private/JavaScript/src` i ma własne testy, które przepuszczają przez czyszczenie zawartość schowka z Worda i Google Docs:

```bash
npm install
npm test
npm run build
```

`npm run build` zapisuje `Resources/Public/JavaScript/Plugin.js`. Zbudowany plik jest w repozytorium, bo instalacja Composerem niczego nie buduje. Nie ma zależności od interfejsu Neos w czasie budowania: CKEditor i magazyn Redux są brane z działającego interfejsu.

## Bezpieczeństwo

W [SECURITY.md](SECURITY.md) opisujemy, jak zgłosić lukę.

## Licencja

MIT, patrz [LICENSE](LICENSE).
