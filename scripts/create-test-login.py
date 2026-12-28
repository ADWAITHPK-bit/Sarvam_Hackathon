"""Create/reuse one real, private password login for this project's local testing.

Run locally with the server credentials in .env. No email is sent. Credentials
are written only to the ignored, owner-readable .local/test-signin.json file.
This is an administrator CLI, never an HTTP route or browser auth bypass.
"""
import json
import os
import secrets
import subprocess
import sys
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'backend'))
from app.config import load_settings
from supabase import create_client


def main():
    load_settings()
    target=ROOT/'.local/test-signin.json'
    ignored=subprocess.run(['git','check-ignore','--quiet','.local/test-signin.json'],cwd=ROOT).returncode==0
    if not ignored: raise RuntimeError('Credential destination must be Git-ignored.')
    url=os.environ['SUPABASE_URL']
    admin=create_client(url,os.environ['SUPABASE_SECRET_KEY'])
    public=create_client(url,os.environ['SUPABASE_PUBLISHABLE_KEY'])
    if target.exists():
        values=json.loads(target.read_text(encoding='utf-8'))
        if values['supabase_url']!=url: raise RuntimeError('Existing test login belongs to another project.')
        user=admin.auth.admin.get_user_by_id(values['account_id']).user
        if not user or not user.user_metadata.get('baatcheet_local_test_login'):
            raise RuntimeError('Existing credentials are not a provisioned test login.')
        public.auth.sign_in_with_password({'email':values['email'],'password':values['password']})
        public.auth.sign_out({'scope':'local'})
        print('Existing test login verified. Open .local/test-signin.json locally. No email sent.')
        return
    target.parent.mkdir(parents=True,exist_ok=True)
    descriptor=os.open(target,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
    created=None
    try:
        if os.name=='nt':
            identity=subprocess.check_output(['whoami'],text=True).strip()
            result=subprocess.run(['icacls',str(target),'/inheritance:r','/grant:r',identity+':(F)'],capture_output=True)
            if result.returncode: raise RuntimeError('Could not restrict the local credentials file.')
        email='baatcheet-test-'+secrets.token_hex(8)+'@example.invalid'
        password=secrets.token_urlsafe(24)+'aA9!'
        created=admin.auth.admin.create_user({'email':email,'password':password,'email_confirm':True,
            'user_metadata':{'baatcheet_local_test_login':True}}).user
        session=public.auth.sign_in_with_password({'email':email,'password':password})
        if not session.session or session.user.id!=created.id: raise RuntimeError('Password verification did not complete.')
        public.auth.sign_out({'scope':'local'})
        payload={'email':email,'password':password,'account_id':created.id,'supabase_url':url,
            'instructions':'Choose Password in BaatCheet sign-in. Keep this file private. This separate testing account has its own family space.'}
        with os.fdopen(descriptor,'w',encoding='utf-8') as output:
            descriptor=None
            json.dump(payload,output,indent=2);output.write('\n')
        print('Real password test login created and verified. Open .local/test-signin.json locally. No email sent.')
    except Exception:
        if descriptor is not None: os.close(descriptor)
        if created: admin.auth.admin.delete_user(created.id)
        target.unlink(missing_ok=True)
        raise


if __name__=='__main__':
    try: main()
    except Exception as error:
        print('Test login setup failed:',getattr(error,'code',type(error).__name__))
        raise SystemExit(1)
