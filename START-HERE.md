# Twiggy Concierge — सबसे पहले यह पढ़ें

**नया AI-first UI देखने के लिए Twiggy.html नहीं खोलना है।** यह केवल पुराने storefront का offline demo है।

1. ZIP extract करें। VS Code में वही folder खोलें जिसमें main.py है।
2. Terminal में:
```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python start_private.py
```
3. Browser में http://127.0.0.1:8011/ खोलें — नया homepage, voice/text Genie और account actions।
4. /explore पुराना storefront है; /genie assistant, /studio developer tools और /owner private owner report है।
5. Gemini key और model ID को private environment में सेट करें। Owner email + SMTP अलग सेटिंग है। किसी भी key को GitHub, HTML या chat में न डालें।

[CONCIERGE-UPGRADE.md](CONCIERGE-UPGRADE.md) में पूरे setup, deployment, database, model, email, payment और location की जानकारी है। [README.md](README.md), [ARCHITECTURE.md](ARCHITECTURE.md) और [RELEASE.md](RELEASE.md) भी अपडेट किए गए हैं। Payment और delivery अभी simulated हैं।
