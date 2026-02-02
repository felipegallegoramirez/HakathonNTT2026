import os
import requests
from bs4 import BeautifulSoup
import time
import urllib.parse
import trafilatura

# Configuración
# He mezclado queries de PDF con queries generales para obtener artículos y blogs
QUERIES = [
    "SAP ABAP classical best practices",
    "SAP ABAP programming guide",
    "SAP ABAP performance tuning tips",
    "clean code ABAP best practices",
    "SAP S/4HANA ABAP development tutorial",
    "SAP ABAP design patterns examples",
    "SAP ABAP unit testing framework",
    "SAP ABAP dictionary concepts",
    "SAP ABAP objects for beginners",
    "SAP ABAP cloud development standards"
]
NUM_RESULTS_TOTAL = 65
OUTPUT_FOLDER = "sap_abap_docs"

def ddg_search(query, num_results_per_query=40):
    url = "https://html.duckduckgo.com/html/"
    headers = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36'
    }
    
    links = []
    payload = {'q': query}
    
    try:
        # Paginamos para encontrar suficientes fuentes variadas
        for page in range(3): 
            response = requests.post(url, data=payload, headers=headers, timeout=10)
            if response.status_code != 200:
                break
                
            soup = BeautifulSoup(response.text, 'html.parser')
            page_links = []
            for a in soup.find_all('a', class_='result__a'):
                link = a.get('href')
                if link:
                    if '/l/?' in link:
                        parsed = urllib.parse.urlparse(link)
                        link = urllib.parse.parse_qs(parsed.query).get('uddg', [None])[0]
                    
                    if link and not any(x in link for x in ['google.com', 'duckduckgo.com', 'bing.com']):
                        page_links.append(link)
            
            if not page_links:
                break
            
            for l in page_links:
                if l not in links:
                    links.append(l)
            
            if len(links) >= num_results_per_query:
                break
                
            next_form = soup.find('form', action='/html/')
            if next_form:
                payload = {}
                for input_tag in next_form.find_all('input'):
                    payload[input_tag.get('name')] = input_tag.get('value')
                time.sleep(1.5)
            else:
                break
                
        return links
    except Exception as e:
        print(f"Error en ddg_search ({query}): {e}")
        return links

def get_existing_urls():
    log_file = os.path.join(OUTPUT_FOLDER, "downloaded_urls.txt")
    if os.path.exists(log_file):
        with open(log_file, 'r', encoding='utf-8') as f:
            return set(line.strip() for line in f if line.strip())
    return set()

def save_url_to_log(url):
    log_file = os.path.join(OUTPUT_FOLDER, "downloaded_urls.txt")
    with open(log_file, 'a', encoding='utf-8') as f:
        f.write(url + '\n')

def download_source(url, folder, current_id):
    headers = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36'}
    try:
        response = requests.get(url, timeout=15, headers=headers, stream=True)
        content_type = response.headers.get('Content-Type', '').lower()
        
        # Caso 1: Es un PDF
        if 'pdf' in content_type or url.lower().endswith('.pdf'):
            path = os.path.join(folder, f"SAP_Doc_{current_id}.pdf")
            with open(path, 'wb') as f:
                for chunk in response.iter_content(chunk_size=8192):
                    f.write(chunk)
            
            if os.path.getsize(path) > 3000:
                print(f"    [PDF] Guardado: {os.path.basename(path)}")
                return True
            else:
                if os.path.exists(path): os.remove(path)
                return False

        # Caso 2: Es contenido web (HTML/Blog/Articulo) -> Convertir a TXT
        else:
            # Intentamos primero con trafilatura (mejor para blogs/artículos)
            downloaded = trafilatura.fetch_url(url)
            result = None
            if downloaded:
                result = trafilatura.extract(downloaded)
            
            # Si trafilatura falla, usamos BeautifulSoup como respaldo para sacar el texto
            if not result or len(result) < 200:
                soup = BeautifulSoup(response.text, 'html.parser')
                # Eliminamos scripts y estilos
                for script_or_style in soup(["script", "style"]):
                    script_or_style.decompose()
                result = soup.get_text(separator='\n')
                # Limpiamos un poco el exceso de saltos de línea
                result = '\n'.join([line.strip() for line in result.splitlines() if line.strip()])

            if result and len(result) > 100:
                path = os.path.join(folder, f"SAP_Source_{current_id}.txt")
                with open(path, 'w', encoding='utf-8') as f:
                    f.write(f"SITIO ORIGINAL: {url}\n")
                    f.write("-" * 50 + "\n\n")
                    f.write(result)
                print(f"    [TXT] Convertido y guardado: {os.path.basename(path)}")
                return True
            else:
                print(f"    Omitido: No se pudo extraer texto útil de {url}")
                return False

    except Exception as e:
        print(f"    Error procesando {url}: {str(e)[:50]}...")
        return False

def download_pdfs():
    if not os.path.exists(OUTPUT_FOLDER):
        os.makedirs(OUTPUT_FOLDER)
        
    downloaded_urls = get_existing_urls()
    # Contar archivos existentes para determinar el siguiente ID
    existing_files = [f for f in os.listdir(OUTPUT_FOLDER) if any(f.startswith(prefix) for prefix in ['SAP_Doc_', 'SAP_Article_', 'SAP_Page_'])]
    current_count = len(existing_files)
    
    if current_count >= NUM_RESULTS_TOTAL:
        print(f"Ya tienes {current_count} fuentes. ¡Meta alcanzada!")
        return

    print(f"--- Faltan {NUM_RESULTS_TOTAL - current_count} fuentes (Ya tienes {current_count}) ---")
    
    for query in QUERIES:
        if current_count >= NUM_RESULTS_TOTAL:
            break
            
        print(f"\nBuscando: {query}")
        links = ddg_search(query)
        
        for url in links:
            if current_count >= NUM_RESULTS_TOTAL:
                break
            
            if url in downloaded_urls:
                continue
                
            print(f"  Intentando: {url[:70]}...")
            success = download_source(url, OUTPUT_FOLDER, current_count + 1)
            
            if success:
                save_url_to_log(url)
                downloaded_urls.add(url)
                current_count += 1
            
            time.sleep(1) # Respeto entre peticiones

    print(f"\nProceso finalizado. Total fuentes recolectadas: {current_count}")

if __name__ == "__main__":
    download_pdfs()
